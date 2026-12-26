package com.testgen.restapi;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;

import javax.swing.SwingUtilities;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.net.BindException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.URI;
import java.util.Locale;

@SpringBootApplication
public class RestApiApplication {

    public static void main(String[] args) {
        new SpringApplicationBuilder(RestApiApplication.class)
                .headless(GraphicsEnvironment.isHeadless())
                // A configured server.port or --server.port still takes priority.
                .properties("server.port=" + defaultPort())
                .run(args);
    }

    private static int defaultPort() {
        // Keep the familiar address when available. Port 0 lets the OS allocate a free port.
        try (ServerSocket probe = new ServerSocket()) {
            probe.setReuseAddress(true);
            probe.bind(new InetSocketAddress(8080));
        } catch (BindException busy) {
            return 0;
        } catch (IOException ignored) {
            // Let Tomcat report any other startup error.
        }
        return 8080;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady(ApplicationReadyEvent event) {
        var env = event.getApplicationContext().getEnvironment();
        Integer port = env.getProperty("local.server.port", Integer.class);
        if (port == null) return; // Non-web tests have no server.
        String scheme = env.getProperty("server.ssl.enabled", Boolean.class, false) ? "https" : "http";
        String path = env.getProperty("server.servlet.context-path", "").replaceAll("/+$", "");
        URI url = URI.create(scheme + "://localhost:" + port + path + "/");
        System.out.println("[TestGen] " + url);
        if (GraphicsEnvironment.isHeadless()) return;
        openBrowser(url);
        SwingUtilities.invokeLater(() -> createTrayIcon(url));
    }

    private void openBrowser(URI url) {
        try {
            if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(url);
                return;
            }
        } catch (IOException | UnsupportedOperationException ignored) {
            // Try the operating system's URL handler below.
        }
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        String handler = os.startsWith("windows") ? "explorer.exe"
                : os.startsWith("mac") ? "open" : "xdg-open";
        try {
            new ProcessBuilder(handler, url.toASCIIString()).start();
        } catch (IOException e) {
            System.err.println("[TestGen] Open this address in your browser: " + url);
        }
    }

    private void createTrayIcon(URI url) {
        if (!SystemTray.isSupported()) {
            System.err.println("SystemTray is not supported on this platform.");
            return;
        }

        SystemTray tray = SystemTray.getSystemTray();

        // Generate a 16x16 blue circle icon
        BufferedImage image = new BufferedImage(16, 16, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = image.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(new Color(0, 101, 189));
        g.fillOval(1, 1, 14, 14);
        g.dispose();

        PopupMenu popup = new PopupMenu();

        MenuItem openItem = new MenuItem("Open in Browser");
        openItem.addActionListener(e -> openBrowser(url));
        popup.add(openItem);

        popup.addSeparator();

        MenuItem exitItem = new MenuItem("Exit");
        // The JVM shutdown hook closes the Spring context and its connection pool.
        exitItem.addActionListener(e -> System.exit(0));
        popup.add(exitItem);

        TrayIcon trayIcon = new TrayIcon(image, "CVUT TestGen", popup);
        trayIcon.setImageAutoSize(true);

        try {
            tray.add(trayIcon);
        } catch (AWTException e) {
            System.err.println("Unable to add tray icon: " + e.getMessage());
        }
    }
}
