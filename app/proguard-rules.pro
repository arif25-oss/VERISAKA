# Aturan ProGuard / R8 untuk Aplikasi Audit Keamanan Informasi

# Pertahankan metadata Kotlin dan konstruktor tanpa argumen untuk refleksi & deserialisasi
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations
-keep class kotlin.Metadata { *; }

# Pertahankan seluruh model data Firestore & anotasi mapping
-keep @androidx.annotation.Keep class * { *; }
-keep @com.google.firebase.firestore.IgnoreExtraProperties class * { *; }
-keep class com.example.model.** { *; }
-keepclassmembers class * {
    @com.google.firebase.firestore.DocumentId <fields>;
    @com.google.firebase.firestore.ServerTimestamp <fields>;
    @com.google.firebase.firestore.PropertyName <fields>;
    @com.google.firebase.firestore.PropertyName <methods>;
}

# Pertahankan kotlinx.serialization untuk rute Navigation Compose
-keepattributes RuntimeVisibleAnnotations,AnnotationDefault
-keepclassmembers class * {
    *** Companion;
}
-keepclasseswithmembers class * {
    public static *** serializer(...);
}
-keep,includedescriptorclasses class com.example.**$$serializer { *; }
-keepclassmembers class com.example.** {
    *** Companion;
}
-keep,includedescriptorclasses class com.example.*Route { *; }
-keep,includedescriptorclasses class com.example.*Route$* { *; }

# Pertahankan kelas Firebase Auth, Firestore, dan Play Services
-keep class com.google.firebase.auth.** { *; }
-keep class com.google.firebase.firestore.** { *; }
-keep class com.google.firebase.Timestamp { *; }
-keepnames class com.google.firebase.firestore.**

# Pertahankan Jetpack Credential Manager & Google Identity
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Pertahankan Coroutines MainDispatcher & exception handlers
-keepnames class kotlinx.coroutines.android.AndroidExceptionPreHandler
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory
-dontwarn kotlinx.coroutines.**

# Hapus otomatis log debugging (v, d, i) pada build release R8
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
}

