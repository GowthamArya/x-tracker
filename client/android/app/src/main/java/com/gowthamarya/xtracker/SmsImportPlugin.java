package com.gowthamarya.xtracker;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

@CapacitorPlugin(
    name = "SmsImport",
    permissions = {
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notificationPrompt")
    }
)
public class SmsImportPlugin extends Plugin {
    private static final String PREFERENCES = "notification_tracking";

    @PluginMethod
    public void consumeSharedMessage(PluginCall call) {
        SharedPreferences preferences = getContext().getSharedPreferences("sms_import", Context.MODE_PRIVATE);
        String message = preferences.getString("pending_message", null);
        preferences.edit().remove("pending_message").apply();

        JSObject result = new JSObject();
        result.put("text", message);
        call.resolve(result);
    }

    @PluginMethod
    public void consumePendingTransactionEdit(PluginCall call) {
        SharedPreferences preferences = getContext().getSharedPreferences("sms_import", Context.MODE_PRIVATE);
        long transactionId = preferences.getLong("pending_transaction_edit", 0L);
        preferences.edit().remove("pending_transaction_edit").apply();
        JSObject result = new JSObject();
        result.put("transactionId", transactionId > 0 ? transactionId : null);
        call.resolve(result);
    }

    @PluginMethod
    public void requestReviewNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("notificationPrompt", call, "reviewNotificationPermissionResult");
    }

    @com.getcapacitor.annotation.PermissionCallback
    private void reviewNotificationPermissionResult(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", Build.VERSION.SDK_INT < 33 || getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
        call.resolve(result);
    }

    @PluginMethod
    public void getNotificationTrackingStatus(PluginCall call) {
        SharedPreferences preferences = getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        JSObject result = new JSObject();
        result.put("configured", preferences.contains("encrypted_token"));
        result.put("accessEnabled", NotificationCaptureService.isAccessEnabled(getContext()));
        result.put("expiresAt", preferences.getLong("expires_at", 0));
        call.resolve(result);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception exception) {
            call.reject("Unable to open Android notification access settings.", exception);
        }
    }

    @PluginMethod
    public void saveNotificationTrackingConfig(PluginCall call) {
        String token = call.getString("token");
        String endpoint = call.getString("endpoint");
        long expiresAt = call.getLong("expiresAt", 0L);
        JSArray sources = call.getArray("sources");
        JSArray rules = call.getArray("rules");
        if (token == null || token.trim().isEmpty() || endpoint == null || !endpoint.startsWith("https://") ||
                expiresAt <= System.currentTimeMillis() || sources == null || rules == null) {
            call.reject("A valid token, HTTPS endpoint, expiry, sources, and rules are required.");
            return;
        }

        try {
            String encryptedToken = NotificationTokenCipher.encrypt(getContext(), token.trim());
            getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
                .putString("encrypted_token", encryptedToken)
                .putString("endpoint", endpoint)
                .putLong("expires_at", expiresAt)
                .putString("sources", sources.toString())
                .putString("rules", rules.toString())
                .apply();
            call.resolve();
        } catch (Exception exception) {
            call.reject("Unable to securely store notification tracking credentials.", exception);
        }
    }

    @PluginMethod
    public void updateNotificationTrackingRules(PluginCall call) {
        JSArray sources = call.getArray("sources");
        JSArray rules = call.getArray("rules");
        if (sources == null || rules == null) {
            call.reject("Sources and rules are required.");
            return;
        }

        getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit()
            .putString("sources", sources.toString())
            .putString("rules", rules.toString())
            .apply();
        call.resolve();
    }

    @PluginMethod
    public void clearNotificationTrackingConfig(PluginCall call) {
        getContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().clear().apply();
        call.resolve();
    }
}
