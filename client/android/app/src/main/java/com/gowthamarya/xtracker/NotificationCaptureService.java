package com.gowthamarya.xtracker;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.os.Bundle;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public final class NotificationCaptureService extends NotificationListenerService {
    private static final String PREFERENCES = "notification_tracking";
    private static final Pattern CURRENCY_AMOUNT = Pattern.compile("(?i)(?:₹\\s*|INR\\s*|Rs\\.?\\s*)([0-9][0-9,]*(?:\\.[0-9]{1,2})?)");
    private static final Pattern TRANSACTION_LANGUAGE = Pattern.compile(
        "(?i)\\b(debit(?:ed)?|credit(?:ed)?|spent|paid|purchase|withdraw(?:n|al)?|received|deposited|transfer(?:red)?|transactions?|payments?|upi|cashback|refund(?:ed)?)\\b");
    private static final Pattern SMS_PACKAGE = Pattern.compile("(?i)(messaging|sms|mms)");
    private static final Pattern BANK_PACKAGE = Pattern.compile("(?i)(bank|sbi|hdfc|icici|axis|kotak|idfc|yesbank|canara|unionbank|federal|indusind|\\bpnb\\b)");
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    public static boolean isAccessEnabled(Context context) {
        String listeners = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        if (listeners == null) return false;
        String expected = new ComponentName(context, NotificationCaptureService.class).flattenToString();
        for (String listener : listeners.split(":")) {
            if (expected.equalsIgnoreCase(listener)) return true;
        }
        return false;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification statusBarNotification) {
        SharedPreferences preferences = getSharedPreferences(PREFERENCES, MODE_PRIVATE);
        if (!preferences.contains("encrypted_token") ||
            preferences.getLong("expires_at", 0L) <= System.currentTimeMillis()) return;
        if (statusBarNotification == null || statusBarNotification.isOngoing() ||
                getPackageName().equals(statusBarNotification.getPackageName())) return;
        Notification notification = statusBarNotification.getNotification();
        Bundle extras = notification == null ? null : notification.extras;
        if (extras == null) return;

        String title = text(extras.getCharSequence(Notification.EXTRA_TITLE));
        String body = text(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        if (body.isEmpty()) body = text(extras.getCharSequence(Notification.EXTRA_TEXT));
        if (body.isEmpty() || title.isEmpty() && body.length() < 12) return;

        String source = identifySource(statusBarNotification.getPackageName(), title, body);
        if (source == null || !hasTransactionLanguage(title, body)) return;
        Matcher amountMatch = CURRENCY_AMOUNT.matcher(title + " " + body);
        if (!amountMatch.find()) return;

        final String notificationTitle = title.isEmpty() ? "Transaction notification" : title.substring(0, Math.min(title.length(), 100));
        final String notificationBody = body.substring(0, Math.min(body.length(), 5000));
        final String notificationSource = source;
        final String amount = amountMatch.group(1).replace(",", "");
        final long postTime = statusBarNotification.getPostTime();
        final long postedAt = postTime > 0 ? postTime : System.currentTimeMillis();
        executor.execute(() -> processNotification(notificationSource, notificationTitle, notificationBody, amount, postedAt));
    }

    private void processNotification(String source, String title, String body, String amount, long postedAt) {
        SharedPreferences preferences = getSharedPreferences(PREFERENCES, MODE_PRIVATE);
        long expiresAt = preferences.getLong("expires_at", 0L);
        String encryptedToken = preferences.getString("encrypted_token", null);
        String endpoint = preferences.getString("endpoint", null);
        if (expiresAt <= System.currentTimeMillis() || encryptedToken == null || endpoint == null) return;
        try {
            JSONArray sources = new JSONArray(preferences.getString("sources", "[]"));
            if (!containsIgnoreCase(sources, source)) return;
            JSONArray rules = new JSONArray(preferences.getString("rules", "[]"));
            if (!matchesRules(rules, title, body)) return;

            String token = NotificationTokenCipher.decrypt(this, encryptedToken);
            JSONObject payload = new JSONObject();
            payload.put("source", source);
            payload.put("title", title);
            payload.put("body", body);
            payload.put("amount", new java.math.BigDecimal(amount));
            payload.put("timestamp", toIsoTimestamp(postedAt));
            send(endpoint, token, payload);
        } catch (Exception ignored) {
            // A malformed notification or unavailable network must not interrupt Android's notification pipeline.
        }
    }

    private static boolean matchesRules(JSONArray rules, String title, String body) {
        boolean hasPositiveRule = false;
        boolean hasPositiveMatch = false;
        for (int index = 0; index < rules.length(); index++) {
            JSONObject rule = rules.optJSONObject(index);
            if (rule == null) continue;
            String field = rule.optString("field", "body");
            String operator = rule.optString("operator", "contains");
            String expected = rule.optString("value", "");
            String value = "title".equalsIgnoreCase(field) ? title : body;
            boolean matches = false;
            try {
                if ("regex".equalsIgnoreCase(operator)) {
                    matches = Pattern.compile(expected, Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE).matcher(value).find();
                } else {
                    matches = value.toLowerCase(Locale.ROOT).contains(expected.toLowerCase(Locale.ROOT));
                }
            } catch (RuntimeException ignored) {
                return false;
            }
            if ("not contains".equalsIgnoreCase(operator) && matches) return false;
            if ("contains".equalsIgnoreCase(operator) || "regex".equalsIgnoreCase(operator)) {
                hasPositiveRule = true;
                hasPositiveMatch |= matches;
            }
        }
        return !hasPositiveRule || hasPositiveMatch;
    }

    private static String identifySource(String packageName, String title, String body) {
        String packageId = packageName == null ? "" : packageName.toLowerCase(Locale.ROOT);
        if (packageId.contains("phonepe")) return "phonepe";
        if (packageId.contains("paytm") || packageId.contains("one97")) return "paytm";
        if (packageId.contains("google.android.apps.nbu.paisa") || packageId.contains("gpay")) return "gpay";
        if (packageId.contains("gmail")) return "gmail";
        if (packageId.contains("outlook") || packageId.contains("email") || packageId.contains("mail")) return "mail";
        if (SMS_PACKAGE.matcher(packageId).find()) return "sms";
        if (BANK_PACKAGE.matcher(packageId).find()) return "bank";
        return "other";
    }

    private static boolean hasTransactionLanguage(String title, String body) {
        String content = title + " " + body;
        return TRANSACTION_LANGUAGE.matcher(content).find() &&
            !content.matches("(?is).*\\b(otp|one[ -]?time password|verification code)\\b.*");
    }

    private static boolean containsIgnoreCase(JSONArray values, String expected) {
        for (int index = 0; index < values.length(); index++) {
            if (expected.equalsIgnoreCase(values.optString(index))) return true;
        }
        return false;
    }

    private static String text(CharSequence value) {
        return value == null ? "" : value.toString().trim();
    }

    private static String toIsoTimestamp(long timestamp) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("UTC"));
        return format.format(new Date(timestamp));
    }

    private static void send(String endpoint, String token, JSONObject payload) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(endpoint).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(10000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Authorization", "Bearer " + token);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(body.length);
        try (OutputStream output = connection.getOutputStream()) {
            output.write(body);
        }
        connection.getResponseCode();
        connection.disconnect();
    }
}