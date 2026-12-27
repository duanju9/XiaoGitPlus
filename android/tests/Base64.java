// JVM test facade only. Not part of android/*.java or the APK.
package android.util;
public final class Base64 {
    public static final int NO_WRAP=2;
    public static String encodeToString(byte[] data,int options) {return java.util.Base64.getEncoder().encodeToString(data);}
    public static byte[] decode(String s,int options) {return java.util.Base64.getDecoder().decode(s);}
}
