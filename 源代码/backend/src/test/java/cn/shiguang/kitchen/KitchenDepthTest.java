package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:xgcookdepth;MODE=MySQL;DATABASE_TO_LOWER=TRUE","kitchen.ai.url=","kitchen.ai.model="})
class KitchenDepthTest {
  @Autowired MenuMapper db; @Autowired ObjectMapper json; @Autowired JdbcTemplate jdbc;
  @Autowired RecipeNutritionService nutrition; @Autowired GuestIdentity identity;
  @Test void offlineSmallTalkIsNotAForcedMealRequestAndCookbookCanAnswer() {
    var c=new AiWorkbenchController(db,new PantryMatcher(db),json,"","","");
    var hello=c.workbench(new AiWorkbenchController.Message("我今天有点累",List.of(),null));
    assertEquals("conversation",hello.responseType()); assertTrue(hello.blocks().get(0).content().contains("辛苦"));
    assertFalse(hello.blocks().stream().anyMatch(b->b.type().equals("recipe_recommendation")));
    var cook=c.workbench(new AiWorkbenchController.Message("炒青菜怎么避免出水？",List.of(),null));
    assertTrue(cook.blocks().get(0).content().contains("沥净"));assertTrue(CookbookAdvice.find("今天考试怎么样").isEmpty());
  }
  @Test void peopleDoingThingsIsNotARecipeRecommendation() {
    var controller=new AiWorkbenchController(db,new PantryMatcher(db),json,"","","");
    for (String q:List.of("你好，你在做什么呢？","你今天在做什么","你平时喜欢做什么","我先复习，怎么做数学题")) {
        var ans=controller.workbench(new AiWorkbenchController.Message(q,List.of(),null));
        assertEquals("conversation",ans.responseType(),q);
        assertFalse(ans.blocks().stream().anyMatch(b->"recipe_recommendation".equals(b.type())),q);
    }
    var dinner=controller.workbench(new AiWorkbenchController.Message("你好，冰箱里有番茄，晚饭做什么？",List.of(),null));
    assertEquals("recipe_recommendation",dinner.responseType());
    assertEquals("薄荷炸排骨",RecipeStudioController.safeRecipeSearchTerm("薄荷炸排骨"));
  }
  @Test void rawPrivateTextIsNeverSentToSearchAndNormalChatOmitsSensitiveFacts() {
    assertEquals("",RecipeStudioController.safeRecipeSearchTerm("我在图书馆，安排一道鸡肉菜"));
    assertEquals("",RecipeStudioController.safeRecipeSearchTerm("小王的炒饭"));
    assertEquals("",RecipeStudioController.safeRecipeSearchTerm("给过敏同学的米饭"));
    assertEquals("番茄炒蛋",RecipeStudioController.safeRecipeSearchTerm("番茄炒蛋"));
    assertTrue(AiWorkbenchController.ordinaryChatOnly("考试有点累，能聊两句吗"));
    assertFalse(AiWorkbenchController.ordinaryChatOnly("今天考试，午饭怎么吃"));
  }
  @Test void acceptsLongerAnswersWithOriginalWhitelistAndSources() throws Exception {
    var s=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
    var payload=new AtomicReference<JsonNode>();String longReply="菜梗先下锅，菜叶后下锅。".repeat(170);
    s.createContext("/chat",e->{try(e){payload.set(json.readTree(e.getRequestBody())); byte[] b=json.writeValueAsBytes(Map.of("choices",List.of(Map.of("message",Map.of("content",json.writeValueAsString(Map.of("text",longReply,"responseType","cooking_guidance","recipeIds",List.of())))))));e.sendResponseHeaders(200,b.length);e.getResponseBody().write(b);}});s.start();
    try {var c=new AiWorkbenchController(db,new PantryMatcher(db),json,"http://127.0.0.1:"+s.getAddress().getPort()+"/chat","mock","");
      var reply=c.workbench(new AiWorkbenchController.Message("炒青菜为什么会出水",List.of(),null));
      assertEquals("AI",reply.source());assertEquals(longReply,reply.blocks().get(0).content());assertEquals(2800,payload.get().path("max_tokens").asInt());
      var messages=payload.get().path("messages"); assertTrue(messages.get(0).path("content").asText().contains("正常聊天"));var facts=json.readTree(messages.get(1).path("content").asText());
      assertTrue(facts.path("publicCookingNotes").size()>0);assertTrue(facts.path("publicCookingNotes").size()<=2);
    } finally {s.stop(0);}
  }
  @Test void draftKeepsEightStepsAndDoesNotManufactureNutritionOrSources() throws Exception {
    var s=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);var payload=new AtomicReference<JsonNode>();
    var steps=List.of("洗净番茄，切成大小相近的块。","鸡蛋在干净的碗中打散。","锅内加少许油，中火加热。","倒入蛋液，用铲子从锅边轻推。","蛋液刚凝固时盛出，先不久炒。","下入番茄，翻动至出汁。","回锅鸡蛋，轻轻拌匀。","待汁水裹住鸡蛋即可装盘。");
    var draft=Map.of("title","番茄炒蛋","servings",2,"ingredients",List.of(Map.of("name","番茄","grams",200),Map.of("name","鸡蛋","grams",100,"note","约两只，按去壳重量")),"steps",steps);
    s.createContext("/chat",e->{try(e){payload.set(json.readTree(e.getRequestBody()));var b=json.writeValueAsBytes(Map.of("choices",List.of(Map.of("message",Map.of("content",json.writeValueAsString(draft))))));e.sendResponseHeaders(200,b.length);e.getResponseBody().write(b);}});s.start();
    try {var rs=new RecipeStudioController(jdbc,json,nutrition,identity,"http://127.0.0.1:"+s.getAddress().getPort()+"/chat","mock","","");
      var d=rs.generate(new RecipeStudioController.GenerateRequest("番茄炒蛋",2,Map.of()));
      assertEquals(steps,d.steps());assertEquals("AI_GENERATED",d.source());assertNull(d.sourceUrl());assertNotNull(d.nutrition());assertEquals(4200,payload.get().path("max_tokens").asInt());
      assertTrue(payload.get().path("messages").get(0).path("content").asText().contains("6–10")); assertNull(d.id());
    } finally {s.stop(0);}
  }
}
