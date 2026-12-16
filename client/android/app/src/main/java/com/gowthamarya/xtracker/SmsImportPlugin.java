package com.gowthamarya.xtracker;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

@CapacitorPlugin(name = "SmsImport")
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
