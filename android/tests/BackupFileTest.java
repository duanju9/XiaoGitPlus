package local.xiaogit.reader;

import java.io.*;

public final class BackupFileTest {
    public static void main(String[] args) throws Exception {
        if (!BackupFile.valid("XiaoGit-20261227.json","{}") || !BackupFile.valid("XiaoGit-library.md","笔记")) throw new AssertionError();
        for (String bad : new String[]{"../../XiaoGit-x.json","XiaoGit-x.apk","XiaoGit-a/b.md","note.json"})
            if (BackupFile.valid(bad,"{}")) throw new AssertionError();
        int max=4*1024*1024;
        for(int n : new int[]{0,max+1}) {
            try { BackupFile.read(new ByteArrayInputStream(new byte[n])); throw new AssertionError(); }
            catch(IOException expected) { }
        }
        if(BackupFile.read(new ByteArrayInputStream(new byte[max])).length!=max) throw new AssertionError();
        System.out.println("PASS: system document filename, extension and 4 MiB limits");
    }
}
