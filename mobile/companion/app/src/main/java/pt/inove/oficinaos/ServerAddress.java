package pt.inove.oficinaos;
import java.net.URI;
final class ServerAddress {
    static String normalize(String value) {
        try {
            URI uri = URI.create(value.trim());
            String host = uri.getHost();
            if (host == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null) return null;
            String path = uri.getRawPath();
            if (path != null && !path.isEmpty() && !path.equals("/")) return null;
            boolean local = host.matches("(?i)(localhost|127\\.[0-9.]+|10\\.[0-9.]+|192\\.168\\.[0-9.]+|172\\.(1[6-9]|2[0-9]|3[01])\\.[0-9.]+|100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.[0-9.]+|[a-z0-9.-]+\\.ts\\.net)");
            if (!"https".equalsIgnoreCase(uri.getScheme()) && !("http".equalsIgnoreCase(uri.getScheme()) && local)) return null;
            return new URI(uri.getScheme().toLowerCase(java.util.Locale.ROOT), null, host.toLowerCase(java.util.Locale.ROOT), uri.getPort(), null, null, null).toASCIIString();
        } catch (Exception invalid) { return null; }
    }

}
