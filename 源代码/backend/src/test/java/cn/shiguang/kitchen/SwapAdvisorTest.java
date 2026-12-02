package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.List;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static cn.shiguang.kitchen.Models.*;

class SwapAdvisorTest {
    final List<Option> eligible = List.of(new Option(5,"香菇",90,"切片"), new Option(8,"胡萝卜",100,"切片"));
    private String run(int status, String reply) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", exchange -> {
            byte[] body = reply.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, body.length);
            try (var os = exchange.getResponseBody()) { os.write(body); }
        });
        server.start();
        try {
            var advisor = new SwapAdvisor("http://127.0.0.1:"+server.getAddress().getPort()+"/","test","",new ObjectMapper());
            var choice = advisor.choose("西葫芦炒蛋",new Line(3,"西葫芦",150),eligible);
            return choice.source()+"/"+choice.option().targetId();
        } finally { server.stop(0); }
    }
    @Test void acceptsOnlyEligibleModelChoices() throws Exception {
        assertEquals("AI 建议/8",run(200,"""
            {"choices":[{"message":{"content":"8"}}]}
            """));
        assertEquals("规则建议/5",run(200,"""
            {"choices":[{"message":{"content":"99"}}]}
            """));
    }
    @Test void malformedOrUnavailableModelFallsBack() throws Exception {
        assertEquals("规则建议/5",run(200,"invalid JSON"));
        assertEquals("规则建议/5",run(503,"unavailable"));
    }
}
