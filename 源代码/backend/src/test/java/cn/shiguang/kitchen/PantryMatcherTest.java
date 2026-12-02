package cn.shiguang.kitchen;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import static cn.shiguang.kitchen.Models.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:matcher;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
        "kitchen.ai.url=", "kitchen.ai.model="})
class PantryMatcherTest {

    @Autowired PantryMatcher matcher;
    @Autowired MenuMapper db;

    static final Set<Integer> ALL_TOOLS = Set.of(1, 2, 3);

    PantryMatcher.Request request(int servings, Set<Integer> ingredients, Map<Integer, Integer> stock,
                                  Set<Integer> avoid, Set<Integer> priority) {
        return new PantryMatcher.Request(servings, ingredients, ALL_TOOLS,
                avoid == null ? Set.of() : avoid, stock, priority == null ? Set.of() : priority);
    }

    Optional<ScoredRecipe> find(List<ScoredRecipe> list, int dishId) {
        return list.stream().filter(r -> r.dish().id() == dishId).findFirst();
    }

    // ---- 回归：增加可用食材，满足制作条件的菜谱总数不得减少（链式，真实数据）----
    @Test
    void addingIngredientsNeverReducesCountChain() {
        // 冰箱模式：每种食材给足量库存
        Map<Integer, Integer> stock = new LinkedHashMap<>();
        int previous = 0;
        for (int id = 1; id <= 40; id++) {
            stock.put(id, 5000);
            int count = matcher.match(request(2, new LinkedHashSet<>(stock.keySet()), stock, null, null)).size();
            assertTrue(count >= previous, "足量库存链：n=" + id + " 数量下降 " + previous + " -> " + count);
            previous = count;
        }
        // 冰箱模式：每种只给 1 单位（小库存），同样不得下降
        Map<Integer, Integer> oneUnit = new LinkedHashMap<>();
        previous = 0;
        for (int id = 1; id <= 40; id++) {
            oneUnit.put(id, 1);
            int count = matcher.match(request(2, new LinkedHashSet<>(oneUnit.keySet()), oneUnit, null, null)).size();
            assertTrue(count >= previous, "1 单位库存链：n=" + id + " 数量下降 " + previous + " -> " + count);
            previous = count;
        }
        // 手动模式（无 stockGrams）：逐个选中
        Set<Integer> picked = new LinkedHashSet<>();
        previous = 0;
        for (int id = 1; id <= 40; id++) {
            picked.add(id);
            int count = matcher.match(request(2, picked, null, null, null)).size();
            assertTrue(count >= previous, "手动链：n=" + id + " 数量下降 " + previous + " -> " + count);
            previous = count;
        }
    }

    // ---- 回归：随机集合对 A⊆B，f(B) 不得小于 f(A) ----
    @Test
    void addingIngredientsNeverReducesCountRandomPairs() {
        var rnd = new Random(20261125);
        for (int round = 0; round < 300; round++) {
            var a = new LinkedHashSet<Integer>();
            var b = new LinkedHashSet<Integer>();
            var stockA = new LinkedHashMap<Integer, Integer>();
            var stockB = new LinkedHashMap<Integer, Integer>();
            for (int id = 1; id <= 40; id++) {
                double r = rnd.nextDouble();
                if (r < 0.33) {
                    a.add(id); b.add(id);
                    int g = 1 + rnd.nextInt(4000);
                    stockA.put(id, g); stockB.put(id, g);
                } else if (r < 0.66) {
                    b.add(id);
                    stockB.put(id, 1 + rnd.nextInt(4000));
                }
            }
            int ca = matcher.match(request(2, a, stockA, null, null)).size();
            int cb = matcher.match(request(2, b, stockB, null, null)).size();
            assertTrue(cb >= ca, "冰箱随机对违反单调：A=" + a + "->" + ca + " B=" + b + "->" + cb);
            // 手动模式
            int ma = matcher.match(request(2, a, null, null, null)).size();
            int mb = matcher.match(request(2, b, null, null, null)).size();
            assertTrue(mb >= ma, "手动随机对违反单调：A=" + a + "->" + ma + " B=" + b + "->" + mb);
        }
    }

    // ---- 分母：菜谱必要食材数，与用户拥有食材总数无关 ----
    @Test
    void percentUsesRecipeRequiredTotalNotPantrySize() {
        // 仅鸡蛋：西葫芦炒蛋满足 1/2 必要食材
        var onlyEgg = matcher.match(request(2, Set.of(2), null, null, null));
        assertEquals(50, find(onlyEgg, 4).orElseThrow().percent());

        // 鸡蛋+西葫芦：2/2
        var both = matcher.match(request(2, Set.of(2, 3), null, null, null));
        assertEquals(100, find(both, 4).orElseThrow().percent());

        // 再加入 8 种无关食材，percent 仍为 100，不被用户食材总数稀释
        var many = matcher.match(request(2, Set.of(2, 3, 5, 6, 8, 11, 12, 20, 25, 30), null, null, null));
        ScoredRecipe recipe4 = find(many, 4).orElseThrow();
        assertEquals(100, recipe4.percent());
    }

    // ---- 分类：立即可做 / 简单补充 / AI 灵活调整 ----
    @Test
    void categoriesAreAssignedByMissingRequiredLines() {
        // 立即可做：两 CORE 全满足
        var ready = matcher.match(request(2, Set.of(2, 3), null, null, null));
        assertEquals(MatchCategory.READY_TO_COOK.name(), find(ready, 4).orElseThrow().category());

        // 简单补充：只满足 1 个必要行
        var easy = matcher.match(request(2, Set.of(2), null, null, null));
        assertEquals(MatchCategory.EASY_SHOP.name(), find(easy, 4).orElseThrow().category());

        // AI 灵活调整：3 个必要行的焖饭只满足 1 个（缺 2 行，含 CORE）
        var flex = matcher.match(request(2, Set.of(6), null, null, null));
        assertEquals(MatchCategory.AI_FLEX.name(), find(flex, 9).orElseThrow().category());

        // 一样必要食材都不满足的方案只能是灵活调整，不被算作“简单补充”
        var none = matcher.match(new PantryMatcher.Request(2, Set.of(20), ALL_TOOLS, Set.of(), null, Set.of(), true));
        assertEquals(MatchCategory.AI_FLEX.name(), find(none, 20).orElseThrow().category());
        assertEquals(0, find(none, 20).orElseThrow().percent());

        // 缺失食材会展示需要量、现有量与缺口
        MissingLine line = find(easy, 4).orElseThrow().missing().get(0);
        assertEquals("西葫芦", line.name());
        assertEquals(300, line.neededGrams());
        assertEquals(0, line.haveGrams());
        assertEquals(300, line.deficitGrams());
    }

    // ---- 回归：冰箱里有食材但克数不够，菜谱不得被丢弃 ----
    @Test
    void partialStockStillRecommendsWithShortage() {
        // 2 人份番茄炒蛋需 番茄 300 克、鸡蛋 200 克；库存各只有一部分
        var list = matcher.match(request(2, Set.of(1, 2), Map.of(1, 150, 2, 100), null, null));
        ScoredRecipe r = find(list, 1).orElseThrow();
        assertEquals(MatchCategory.EASY_SHOP.name(), r.category());
        assertEquals(0, r.percent());
        assertEquals(150, r.missing().stream().filter(m -> m.name().equals("番茄"))
                .findFirst().orElseThrow().deficitGrams());
        assertEquals(100, r.missing().stream().filter(m -> m.name().equals("鸡蛋"))
                .findFirst().orElseThrow().deficitGrams());

        // 克数补足到所需量后，同一道菜升级为立即可做
        var enough = matcher.match(request(2, Set.of(1, 2), Map.of(1, 300, 2, 200), null, null));
        assertEquals(MatchCategory.READY_TO_COOK.name(), find(enough, 1).orElseThrow().category());
        assertEquals(100, find(enough, 1).orElseThrow().percent());
    }

    // ---- 常备调味料缺失不阻塞，仅提示 ----
    @Test
    void seasoningDoesNotBlockReadyToCook() {
        // recipe 18 豆豉五花肉炒菜花：给五花肉、菜花，不给豆豉
        var list = matcher.match(request(2, Set.of(37, 38), null, null, null));
        ScoredRecipe r = find(list, 18).orElseThrow();
        assertEquals(MatchCategory.READY_TO_COOK.name(), r.category());
        MissingLine seasoning = r.missing().stream().filter(m -> m.name().equals("豆豉")).findFirst().orElseThrow();
        assertEquals(IngredientRole.SEASONING.name(), seasoning.role());
    }

    // ---- 优先使用食材：默认不强制，指定后命中并影响排序 ----
    @Test
    void priorityIngredientsBoostWithoutForcingAll() {
        // 默认无优先：priorityHits 为 0
        var normal = matcher.match(request(2, Set.of(2, 3), null, null, null));
        assertEquals(0, find(normal, 4).orElseThrow().priorityHits());

        // 指定鸡蛋为优先消耗
        var prioritized = matcher.match(request(2, Set.of(2, 3), null, null, Set.of(2)));
        assertEquals(1, find(prioritized, 4).orElseThrow().priorityHits());

        // 同为立即可做的菜，命中优先食材的菜排在前面
        var list = matcher.match(request(2, Set.of(1, 2, 3), null, null, Set.of(3)));
        assertEquals(4, list.get(0).dish().id()); // 西葫芦炒蛋命中西葫芦，排在番茄炒蛋之前
    }

    // ---- 可替代食材：原行缺失但替代可用时视为满足 ----
    @Test
    void availableSubstitutionSatisfiesLine() {
        // 手动模式：番茄炒蛋不给番茄，给西葫芦（swap 1→3）
        var manual = matcher.match(request(2, Set.of(2, 3), null, null, null));
        ScoredRecipe r = find(manual, 1).orElseThrow();
        assertEquals(100, r.percent());
        assertTrue(r.substitutes().stream().anyMatch(s -> s.equals("番茄→西葫芦")));

        // 冰箱模式：西葫芦库存足量（2 人份需 300g）
        var pantry = matcher.match(request(2, Set.of(2, 3), Map.of(2, 200, 3, 300), null, null));
        assertEquals(100, find(pantry, 1).orElseThrow().percent());
    }

    // ---- 保留忌口与厨具硬约束 ----
    @Test
    void keepsAvoidAndToolConstraints() {
        var avoided = matcher.match(request(2, Set.of(2, 3), null, Set.of(2), null));
        assertTrue(find(avoided, 4).isEmpty());

        var noWok = matcher.match(new PantryMatcher.Request(2, Set.of(2, 3), Set.of(2), Set.of(), null, Set.of()));
        assertTrue(find(noWok, 4).isEmpty()); // 西葫芦炒蛋需要炒锅
    }
}
