# Regole di R8 per Sintonia (applicate all'app come regole del consumatore del plugin).
# Il resto del codice (Media3, AndroidX, librerie Google) si riduce e si offusca: Google Play chiede almeno il 25%.

# Capacitor trova plugin, metodi e callback per nome (riflessione) e la WebView chiama il ponte JavaScript
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
    public <init>(...);
}
-keep public class * extends com.getcapacitor.Plugin { public <init>(...); }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod

# il plugin di Sintonia: servizio, widget, worker e ricevitori sono dichiarati nel manifest o istanziati per nome
-keep class com.perpetux.sintonia.** { *; }

# jaudiotagger (scrittura dei tag della musica) usa riflessione e classi facoltative
-keep class org.jaudiotagger.** { *; }
-dontwarn org.jaudiotagger.**
-dontwarn javax.imageio.**
-dontwarn java.awt.**
-dontwarn javax.swing.**
-dontwarn javax.management.**
