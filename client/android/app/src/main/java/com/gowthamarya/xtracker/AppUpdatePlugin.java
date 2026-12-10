package com.gowthamarya.xtracker;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url");
        String expectedChecksum = call.getString("checksum");
        String fileName = call.getString("fileName", "x-tracker.apk");

        if (url == null || expectedChecksum == null) {
            call.reject("A download URL and SHA256 checksum are required.");
            return;
        }

        executor.execute(() -> {
            try {
                File output = download(url, fileName);
                String actualChecksum = sha256(output);
                if (!expectedChecksum.equalsIgnoreCase(actualChecksum)) {
                    output.delete();
                    call.reject("The downloaded APK failed SHA256 verification.");
                    return;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    !getContext().getPackageManager().canRequestPackageInstalls()) {
                    openInstallPermissionSettings();
                    call.reject("Allow installs from X-Tracker, then tap Update again.");
                    return;
                }

                launchInstaller(output);
                JSObject result = new JSObject();
                result.put("installed", true);
                call.resolve(result);
            } catch (Exception exception) {
                call.reject("APK download or installation failed.", exception);
            }
        });
    }

    private File download(String url, String fileName) throws IOException {
        DownloadManager manager =
            (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            throw new IOException("Android download service is unavailable.");
        }

        File directory = new File(getContext().getExternalFilesDir(
            Environment.DIRECTORY_DOWNLOADS), "updates");
        if (!directory.exists() && !directory.mkdirs()) {
            throw new IOException("Could not create the APK download directory.");
        }

        File output = new File(directory, fileName);
        if (output.exists() && !output.delete()) {
            throw new IOException("Could not replace the previous APK download.");
        }

        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
            .setTitle("X-Tracker update")
            .setDescription("Downloading the latest X-Tracker APK")
            .setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setDestinationUri(Uri.fromFile(output))
            .setAllowedOverMetered(true)
            .setAllowedOverRoaming(false);

        long downloadId = manager.enqueue(request);
        DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
        while (true) {
            try (android.database.Cursor cursor = manager.query(query)) {
                if (cursor == null || !cursor.moveToFirst()) {
                    throw new IOException("The APK download could not be tracked.");
                }

                int status = cursor.getInt(cursor.getColumnIndexOrThrow(
                    DownloadManager.COLUMN_STATUS));
                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    return output;
                }
                if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(
                        DownloadManager.COLUMN_REASON));
                    throw new IOException("APK download failed with reason " + reason + ".");
                }
            }

            try {
                Thread.sleep(500);
            } catch (InterruptedException interruptedException) {
                Thread.currentThread().interrupt();
                throw new IOException("APK download was interrupted.", interruptedException);
            }
        }
    }

    private String sha256(File file) throws IOException, NoSuchAlgorithmException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream stream = new FileInputStream(file)) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = stream.read(buffer)) != -1) {
                digest.update(buffer, 0, count);
            }
        }

        StringBuilder checksum = new StringBuilder();
        for (byte value : digest.digest()) {
            checksum.append(String.format(Locale.US, "%02x", value));
        }
        return checksum.toString();
    }

    private void openInstallPermissionSettings() {
        Intent intent = new Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    private void launchInstaller(File apk) {
        Uri uri = FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getContext().startActivity(intent);
    }
}
