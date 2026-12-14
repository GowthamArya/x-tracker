package com.gowthamarya.xtracker;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SmsImport")
public class SmsImportPlugin extends Plugin {
    @PluginMethod
    public void consumeSharedMessage(PluginCall call) {
        SharedPreferences preferences = getContext().getSharedPreferences("sms_import", Context.MODE_PRIVATE);
        String message = preferences.getString("pending_message", null);
        preferences.edit().remove("pending_message").apply();

        JSObject result = new JSObject();
        result.put("text", message);
        call.resolve(result);
    }
}
