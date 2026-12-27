package local.xiaogit.reader;

import java.io.*;
import java.nio.charset.StandardCharsets;

final class BackupFile {
    private static final int LIMIT=4*1024*1024;
    static boolean valid(String name, String content) {
        return name.matches("XiaoGit-[a-zA-Z0-9_-]{1,70}[.](json|md)") && !content.isEmpty()
            && content.length()<=LIMIT && content.getBytes(StandardCharsets.UTF_8).length<=LIMIT;
    }
    static byte[] read(InputStream in) throws IOException {
        if(in==null) throw new IOException();
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[16384];
        int n;
        while ((n=in.read(buf))!=-1) {
            if(n<=0 || out.size()+n>LIMIT) throw new IOException();
            out.write(buf,0,n);
        }
        if(out.size()==0) throw new IOException();
        return out.toByteArray();
    }
}
