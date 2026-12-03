package pt.inove.oficinaos;
import org.junit.Test;
import static org.junit.Assert.*;
public final class ServerAddressTest {
    @Test public void acceptsOnlyRootHttpsOrPrivateHttpOrigins() {
        assertEquals("http://100.88.163.82:4002", ServerAddress.normalize("http://100.88.163.82:4002/"));
        assertEquals("http://192.168.0.7:4002", ServerAddress.normalize("http://192.168.0.7:4002"));
        assertEquals("https://oficina.inove.pt", ServerAddress.normalize("https://OFICINA.INOVE.PT/"));
        for (String invalid : new String[]{ "http://public.example", "javascript:alert(1)", "https://user:pass@oficina.inove.pt", "https://oficina.inove.pt/other", "https://oficina.inove.pt?redirect=evil", "https://oficina.inove.pt#other", "http://100.128.1.1:4002" }) {
            assertNull(invalid, ServerAddress.normalize(invalid));
        }
    }
}
