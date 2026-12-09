package cn.shiguang.kitchen;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.*;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:menu;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
    "kitchen.ai.url=", "kitchen.ai.model="})
@AutoConfigureMockMvc
class MenuTest {
    @Autowired MockMvc api;

    ResultActions postJson(String path, String body) throws Exception {
        return api.perform(post("/api/" + path).contentType("application/json").content(body));
    }
    ResultActions search(String ingredients, String tools, String avoid) throws Exception {
        return postJson("recommendations", """
            {"servings":3,"ingredients":%s,"tools":%s,"avoid":%s}
            """.formatted(ingredients, tools, avoid));
    }
    ResultActions swap(int dish, int source, String avoid) throws Exception {
        return postJson("recipes/" + dish + "/substitutions", """
            {"servings":3,"sourceId":%d,"avoid":%s,"available":[2,8]}
            """.formatted(source, avoid));
    }
    @Test void ranksExactBeforePartialAndDeduplicatesInput() throws Exception {
        // 输入重复 id 由 Set 去重；西葫芦可替代番茄，两道菜都可立即做，但直接匹配的排前面
        search("[2,3,3]", "[1]", "[]").andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[*].category").value(everyItem(equalTo("READY_TO_COOK"))))
            .andExpect(jsonPath("$[0].dish.id").value(4))
            .andExpect(jsonPath("$[0].substitutes").isEmpty())
            .andExpect(jsonPath("$[1].dish.id").value(1))
            .andExpect(jsonPath("$[1].substitutes[0]").value("番茄→西葫芦"));
        // 精确匹配（立即可做）排在部分匹配（简单补充）之前
        search("[1,2]", "[1]", "[]").andExpect(status().isOk())
            .andExpect(jsonPath("$[0].dish.id").value(1))
            .andExpect(jsonPath("$[0].category").value("READY_TO_COOK"))
            .andExpect(jsonPath("$[1].dish.id").value(4))
            .andExpect(jsonPath("$[1].category").value("EASY_SHOP"))
            .andExpect(jsonPath("$[1].missing[0].name").value("西葫芦"));
    }
    @Test void excludesAvoidedEvenWhenAvailable() throws Exception {
        search("[2,3]", "[1]", "[2]").andExpect(jsonPath("$.length()").value(0));
    }
    @Test void optionalIngredientsKeepMatchesWhileMustUseNarrowsThem() throws Exception {
        postJson("recommendations", """
            {"servings":2,"ingredients":[1,2,3],"tools":[1],"avoid":[],"mustUse":[3]}
            """).andExpect(status().isOk())
            .andExpect(jsonPath("$[*].dish.title").value(everyItem(containsString("西葫芦"))));
        postJson("recommendations", """
            {"servings":2,"ingredients":[1,2,3],"tools":[1],"avoid":[],"mustUse":[4]}
            """).andExpect(status().isBadRequest());
    }
    @Test void enforcesToolsAndRequiresOverlap() throws Exception {
        search("[2,3]", "[2]", "[]")
            .andExpect(jsonPath("$[*].dish.id").value(hasItem(28)))
            .andExpect(jsonPath("$[*].dish.id").value(not(hasItem(4))));
        // 胡萝卜可替代西葫芦，与菜谱产生交集，按替代命中处理
        search("[8]", "[1]", "[]").andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].dish.id").value(4))
            .andExpect(jsonPath("$[0].substitutes[0]").value("西葫芦→胡萝卜"));
    }
    @Test void pantryMatchingChecksPortionQuantities() throws Exception {
        postJson("recommendations", """
            {"servings":3,"ingredients":[2,3],"tools":[1],"avoid":[],
             "stockGrams":{"2":300,"3":449}}
            """).andExpect(status().isOk())
            .andExpect(jsonPath("$[0].dish.id").value(1))
            .andExpect(jsonPath("$[1].dish.id").value(4))
            .andExpect(jsonPath("$[1].missing[0].name").value("西葫芦"));
        postJson("recommendations", """
            {"servings":3,"ingredients":[2,3],"tools":[1],"avoid":[],
             "stockGrams":{"2":300,"3":-1}}
            """).andExpect(status().isBadRequest());
    }
    @Test void scalesPortions() throws Exception {
        api.perform(get("/api/recipes/4?servings=3")).andExpect(jsonPath("$.ingredients[1].grams").value(450))
            .andExpect(jsonPath("$.steps.length()").value(3));
    }
    @Test void breakfastCatalogIncludesTraditionalAndNoodleOptions() throws Exception {
        api.perform(get("/api/catalog")).andExpect(status().isOk())
            .andExpect(jsonPath("$.ingredients[?(@.name == '包子')].id").value(hasItem(52)))
            .andExpect(jsonPath("$.ingredients[?(@.name == '油条')].id").value(hasItem(53)))
            .andExpect(jsonPath("$.ingredients[?(@.name == '米线')].id").value(hasItem(55)));
        api.perform(get("/api/recipes/32?servings=2")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dish.title").value("包子鸡蛋牛奶早餐"))
            .andExpect(jsonPath("$.ingredients[?(@.name == '包子')].grams").value(hasItem(320)))
            .andExpect(jsonPath("$.steps.length()").value(4));
        api.perform(get("/api/recipes/33?servings=1")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dish.title").value("油条豆浆早餐"));
        api.perform(get("/api/recipes/34?servings=1")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dish.title").value("番茄鸡蛋米线"));
        api.perform(get("/api/recipes/35?servings=1")).andExpect(status().isOk())
            .andExpect(jsonPath("$.dish.title").value("青菜鸡蛋汤面"));
    }
    @Test void importedTutorialKeepsProvenanceAndReferenceCaloriesSeparate() throws Exception {
        api.perform(get("/api/recipes/22?servings=2"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.ingredients[0].grams").value(200))
            .andExpect(jsonPath("$.steps.length()").value(7))
            .andExpect(jsonPath("$.steps[1]").value(containsString("冷水同时下锅")))
            .andExpect(jsonPath("$.steps[4]").value(containsString("半透明")))
            .andExpect(jsonPath("$.tutorial.platform").value("GitHub · HowToCook"))
            .andExpect(jsonPath("$.tutorial.url").value(containsString("58c1b9af7900a9489c340bca39ef94a9a62314b1")))
            .andExpect(jsonPath("$.sourceCalories").value("65 大卡"))
            .andExpect(jsonPath("$.sourceNote").value(containsString("两人")));
        api.perform(get("/api/recipes/27?servings=1"))
            .andExpect(jsonPath("$.tools[0].name").value("蒸锅"));
    }
    @Test void rejectsInvalidRequests() throws Exception {
        search("[]","[1]","[]").andExpect(status().isBadRequest());
        api.perform(get("/api/recipes/4?servings=13")).andExpect(status().isBadRequest());
        api.perform(get("/api/recipes/909")).andExpect(status().isNotFound());
        swap(4,9,"[]").andExpect(status().isBadRequest());
    }
    @Test void favorsPantryAndReturnsRevisedQuantitiesAndSteps() throws Exception {
        swap(4,3,"[]").andExpect(jsonPath("$.source").value("规则建议"))
            .andExpect(jsonPath("$.preview.dish.title").value("胡萝卜炒蛋"))
            .andExpect(jsonPath("$.preview.ingredients[1].grams").value(300));
        swap(1,1,"[]").andExpect(jsonPath("$.preview.steps[2]").value("加少量水将西葫芦炒软，再拌入熟蛋，按口味加盐。"));
    }
    @Test void substitutionRespectsAllRemainingIngredients() throws Exception {
        swap(4,3,"[5,8]").andExpect(status().isUnprocessableEntity());
        swap(4,3,"[2]").andExpect(status().isUnprocessableEntity());
        swap(4,3,"[3,8]").andExpect(jsonPath("$.preview.dish.title").value("香菇炒蛋"));
        swap(4,2,"[]").andExpect(status().isUnprocessableEntity());
    }
}
