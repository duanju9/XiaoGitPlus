// Exercise the exact static markup filter from the staged Android build on the JVM.
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;

class ReadTrending {
    public static void main(String[] args) throws Exception {
        Class<?> pages = Class.forName("local.xiaogit.reader.GitHubPages");
        Method filter = pages.getDeclaredMethod("filterTrendingRows",String.class);
        filter.setAccessible(true);
        String input = new String(System.in.readAllBytes(),StandardCharsets.UTF_8);
        String result = (String)filter.invoke(null, input);
        System.out.write(result.getBytes(StandardCharsets.UTF_8));
    }
}
