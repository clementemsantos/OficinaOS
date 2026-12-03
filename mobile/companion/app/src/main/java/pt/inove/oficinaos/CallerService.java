package pt.inove.oficinaos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.telecom.Call;
import android.telecom.CallScreeningService;
import android.webkit.CookieManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public final class CallerService extends CallScreeningService {
    @Override public void onScreenCall(Call.Details details) {
        // Respond immediately; lookup latency must never delay or block a call.
        if (details.getCallDirection() != Call.Details.DIRECTION_INCOMING) return;
        respondToCall(details, new CallResponse.Builder().setDisallowCall(false).setRejectCall(false).setSkipCallLog(false).setSkipNotification(false).build());
        Uri handle = details.getHandle();
        if (handle == null) return;
        String phone = handle.getSchemeSpecificPart();
        if (phone == null || phone.length() > 32 || !phone.matches("\\+?[0-9 ()-]{7,32}")) return;
        if (MainActivity.showIncomingIfVisible(phone)) return;
        String base = getSharedPreferences("connection", MODE_PRIVATE).getString("base", "");
        if (ServerAddress.normalize(base) == null) return;
        // Notify even if the server is offline; enrich only with an authenticated exact match.
        notifyCall(phone, "Chamada recebida — abrir ficha");
        new Thread(() -> notifyCall(phone, lookupName(base, phone)), "oficinaos-caller").start();
    }

    private String lookupName(String base, String phone) {
        HttpURLConnection connection = null;
        try {
            String cookie = CookieManager.getInstance().getCookie(base);
            if (cookie == null || cookie.isEmpty()) return "Entre no OficinaOS para identificar o cliente";
            connection = (HttpURLConnection) new URL(base + "/api/phone-companion/lookup?phone=" + Uri.encode(phone)).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(2000); connection.setReadTimeout(2000);
            connection.setRequestProperty("Cookie", cookie);
            connection.setRequestProperty("Accept", "application/json");
            if (connection.getResponseCode() != 200) return "Abrir OficinaOS para consultar cliente";
            byte[] body;
            try (InputStream stream = connection.getInputStream(); ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
                byte[] part = new byte[1024];
                int count;
                while ((count = stream.read(part)) != -1) {
                    if (buffer.size() + count > 8192) return "Abrir OficinaOS para consultar cliente";
                    buffer.write(part, 0, count);
                }
                body = buffer.toByteArray();
            }
            JSONArray customers = new JSONObject(new String(body, StandardCharsets.UTF_8)).getJSONArray("customers");
            if (customers.length() == 1) return customers.getJSONObject(0).getString("name");
            return customers.length() == 0 ? "Número sem ficha identificada" : "Número partilhado — escolher cliente";
        } catch (Exception unavailable) { return "Chamada recebida — abrir OficinaOS"; }
        finally { if (connection != null) connection.disconnect(); }
    }

    private void notifyCall(String phone, String title) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel("calls", "Identificação de clientes", NotificationManager.IMPORTANCE_HIGH);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
        Intent open = new Intent(this, MainActivity.class).putExtra("phone", phone).setData(Uri.parse("oficinaos:caller/" + Uri.encode(phone))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(this, phone.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification publicView = new Notification.Builder(this, "calls").setSmallIcon(android.R.drawable.sym_call_incoming).setContentTitle("OficinaOS — chamada recebida").build();
        Notification notice = new Notification.Builder(this, "calls").setSmallIcon(android.R.drawable.sym_call_incoming).setContentTitle(title).setContentText(phone + " — toque para abrir a ficha").setContentIntent(pending).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(publicView).build();
        try { manager.notify(phone.hashCode(), notice); } catch (SecurityException permissionMissing) { /* User can still use the app manually. */ }
    }
}
