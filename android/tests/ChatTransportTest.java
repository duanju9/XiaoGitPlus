package local.xiaogit.reader;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

public class ChatTransportTest {
    public static void main(String[] args) throws Exception {
        CountDownLatch first=new CountDownLatch(1);
        try(ServerSocket server=new ServerSocket(0,1,InetAddress.getByName("127.0.0.1"))){
            CompletableFuture<Void> peer=CompletableFuture.runAsync(()->{
                try(Socket c=server.accept()){
                    c.setSoTimeout(5000);
                    BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8));
                    String s;boolean accept=false;
                    while(!(s=in.readLine()).isEmpty())if(s.contains("text/event-stream"))accept=true;
                    if(!accept||in.read()!='{'||in.read()!='}')throw new AssertionError();
                    OutputStream out=c.getOutputStream();
                    out.write("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\ndata: 首段\n\n".getBytes(StandardCharsets.UTF_8));out.flush();
                    if(!first.await(5,TimeUnit.SECONDS))throw new AssertionError("buffered until EOF");
                    out.write("data: [DONE]\n\n".getBytes(StandardCharsets.UTF_8));out.flush();
                }catch(Exception e){throw new CompletionException(e);}
            });
            HttpURLConnection conn=(HttpURLConnection)new URL("http://127.0.0.1:"+server.getLocalPort()+"/").openConnection(Proxy.NO_PROXY);
            ByteArrayOutputStream collected=new ByteArrayOutputStream();
            int status=ChatTransport.post(conn,"{}",true,part->{collected.write(part,0,part.length);first.countDown();});
            peer.get();conn.disconnect();
            if(status!=200||!collected.toString("UTF-8").equals("data: 首段\n\ndata: [DONE]\n\n"))throw new AssertionError();
            System.out.println("PASS native transport: first bytes delivered before server sends final frame");
        }
    }
}
