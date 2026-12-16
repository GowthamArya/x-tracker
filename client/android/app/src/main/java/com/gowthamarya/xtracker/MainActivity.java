package com.gowthamarya.xtracker;

import android.os.Bundle;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(SmsImportPlugin.class);
        super.onCreate(savedInstanceState);
        storeSharedMessage(getIntent());
        storePendingTransactionEdit(getIntent());
        CookieManager.getInstance().setAcceptThirdPartyCookies(
            getBridge().getWebView(),
            true);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#9f5b61"));
        getWindow().setNavigationBarColor(Color.parseColor("#f7f7f9"));
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        storeSharedMessage(intent);
        storePendingTransactionEdit(intent);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new Event('xtracker-sms-shared'))",
                null);
            getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new Event('xtracker-edit-transaction'))",
                null);
        }
    }

    private void storeSharedMessage(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        SharedPreferences preferences = getSharedPreferences("sms_import", Context.MODE_PRIVATE);
        preferences.edit().putString("pending_message", text.trim()).apply();
    }

    private void storePendingTransactionEdit(Intent intent) {
        if (intent == null) return;
        long transactionId = intent.getLongExtra("xtracker_transaction_id", 0L);
        if (transactionId <= 0) return;
        SharedPreferences preferences = getSharedPreferences("sms_import", Context.MODE_PRIVATE);
        preferences.edit().putLong("pending_transaction_edit", transactionId).apply();
    }
}
