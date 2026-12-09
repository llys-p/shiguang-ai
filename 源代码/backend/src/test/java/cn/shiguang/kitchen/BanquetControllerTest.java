package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import java.util.List;
import java.util.Set;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:banquet;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model=" })
@AutoConfigureMockMvc
class BanquetControllerTest {
    @Autowired MockMvc api;
    @Autowired ObjectMapper json;

    private static String body(String extra) {
        return "{\"servings\":8,\"scene\":\"family\",\"elders\":true,\"kids\":true,"
                + "\"avoid\":[],\"tools\":[]" + extra + "}";
    }

    @Test void eightPeopleGetBalancedCourseAndMergedShopping() throws Exception {
        String raw = api.perform(post("/api/banquet").contentType("application/json").content(body("}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.servings").value(8))
                .andExpect(jsonPath("$.groups[*].key", hasItems("hot", "staple")))
                .andExpect(jsonPath("$.shopping.length()", greaterThan(5)))
                .andExpect(jsonPath("$.notes", hasItem(containsString("老人或小孩"))))
                .andReturn().getResponse().getContentAsString();
        var tree = json.readTree(raw);
        int total = tree.path("totalDishes").asInt();
        assertTrue(total >= 6, "8 人一桌至少 6 道菜，实际 " + total);
        // 同一食材只能出现一次采购行
        var ids = new java.util.ArrayList<Integer>();
        tree.path("shopping").forEach(line -> ids.add(line.path("ingredientId").asInt()));
        assertEquals(ids.size(), Set.copyOf(ids).size(), "采购汇总出现重复食材");
        // 每道菜的替换候选不能是它自己；池子足够时至少要给出一个替代
        int withAlternatives = 0;
        for (var group : tree.path("groups")) {
            for (var item : group.path("items")) {
                if (item.path("alternatives").size() > 0) withAlternatives++;
                for (var alt : item.path("alternatives"))
                    assertNotEquals(item.path("id").asInt(), alt.path("id").asInt(), "替换候选不能是自身");
            }
        }
        assertTrue(withAlternatives >= 3, "整桌至少三道菜应给出替换候选");
        // 早餐类菜谱不进正餐整桌菜单
        tree.path("groups").forEach(group -> group.path("items").forEach(item -> {
            String title = item.path("title").asText();
            for (String breakfast : List.of("早餐", "油条", "包子", "豆浆", "燕麦", "米线"))
                assertFalse(title.contains(breakfast), "正餐菜单出现了早餐菜：" + title);
        }));
    }

    @Test void avoidIngredientNeverEntersTheTable() throws Exception {
        String raw = api.perform(post("/api/banquet").contentType("application/json")
                .content("{\"servings\":6,\"scene\":\"friends\",\"elders\":false,\"kids\":false,"
                        + "\"avoid\":[2],\"tools\":[]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        var tree = json.readTree(raw);
        tree.path("groups").forEach(group -> group.path("items").forEach(item ->
                item.path("ingredients").forEach(line ->
                        assertNotEquals(2, line.path("id").asInt(), "忌口食材仍出现在：" + item.path("title").asText()))));
    }

    @Test void toolsLimitKeepsOnlyRegisteredCookware() throws Exception {
        String raw = api.perform(post("/api/banquet").contentType("application/json")
                .content("{\"servings\":5,\"scene\":\"family\",\"elders\":false,\"kids\":false,"
                        + "\"avoid\":[],\"tools\":[1]}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        var tree = json.readTree(raw);
        tree.path("groups").forEach(group -> group.path("items").forEach(item ->
                item.path("tools").forEach(tool -> assertEquals("炒锅", tool.asText(), "只用炒锅时不应出现其它厨具"))));
    }

    @Test void invalidPartySizeIsRejected() throws Exception {
        for (String invalid : List.of(body("}").replace("\"servings\":8", "\"servings\":1"),
                body("}").replace("\"servings\":8", "\"servings\":31"),
                body("}").replace("\"scene\":\"family\"", "\"scene\":\"picnic\""),
                body(",\"maxMinutes\":0}"))) {
            api.perform(post("/api/banquet").contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test void tooFewEligibleRecipesExplainsTheLimit() throws Exception {
        api.perform(post("/api/banquet").contentType("application/json")
                .content("{\"servings\":12,\"scene\":\"festival\",\"elders\":false,\"kids\":false,"
                        + "\"avoid\":[],\"tools\":[],\"maxMinutes\":1}"))
                .andExpect(status().isUnprocessableEntity());
    }
}
