package cn.shiguang.kitchen;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import static cn.shiguang.kitchen.Models.*;

/**
 * V5 受控只读工具层。所有工具只读取当前请求携带的角色上下文或菜谱目录，
 * 不写数据库、不执行 SQL；写操作继续走前端确认后的业务模块。
 * 每个工具都校验参数、捕获异常并返回可追踪的步骤记录（名称、耗时、成功与否）。
 */
final class AssistantTools {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(AssistantTools.class);
    static final Set<String> READ_ONLY_TOOLS = Set.of(
            "get_user_profile", "get_fridge_inventory", "get_daily_nutrition", "get_meal_plan",
            "search_recipes", "get_recipe_details", "recommend_substitutions", "create_shopping_list");
    private static final Pattern PLAN_LINE = Pattern.compile("(?m)(20\\d{2}-\\d{2}-\\d{2})\\s+(breakfast|lunch|dinner)\\s*:\\s*(.+)$");
    private static final int MAX_STEPS = 10;

    record Step(String tool, String label, boolean ok, long durationMs, Object data, String error) {}

    private final MenuMapper db;
    private final RecipeKnowledgeBase knowledge;

    AssistantTools(MenuMapper db) {
        this.db = db;
        this.knowledge = new RecipeKnowledgeBase(db);
    }

    /** 按工具名执行；任何非法参数或异常都变成 ok=false 的步骤，不向上抛出。 */
    Step invoke(String tool, Map<String, Object> args, AiWorkbenchController.Context context, int servings) {
        long started = System.nanoTime();
        try {
            if (tool == null || !READ_ONLY_TOOLS.contains(tool)) {
                return fail(tool, started, "不支持的工具");
            }
            Object data = switch (tool) {
                case "get_user_profile" -> profile(context);
                case "get_fridge_inventory" -> inventory(context);
                case "get_daily_nutrition" -> nutrition(context);
                case "get_meal_plan" -> plan(context);
                case "search_recipes" -> searchRecipes(args);
                case "get_recipe_details" -> recipeDetails(args, servings);
                case "recommend_substitutions" -> substitutions(args);
                case "create_shopping_list" -> shoppingList(args, context, servings);
                default -> throw new IllegalArgumentException("不支持的工具");
            };
            Step step = new Step(tool, label(tool), true, elapsed(started), data, null);
            LOG.info("AI tool {} ok=true durationMs={}", tool, step.durationMs());
            return step;
        } catch (IllegalArgumentException badArgs) {
            Step step = fail(tool, started, badArgs.getMessage() == null ? "参数无效" : badArgs.getMessage());
            LOG.info("AI tool {} ok=false durationMs={} reason={}", tool, step.durationMs(), step.error());
            return step;
        } catch (RuntimeException error) {
            Step step = fail(tool, started, "工具执行失败");
            LOG.warn("AI tool {} ok=false durationMs={} error={}", tool, step.durationMs(), error.getClass().getSimpleName());
            return step;
        }
    }

    private static Step fail(String tool, long started, String error) {
        return new Step(tool, label(tool), false, elapsed(started), null, error);
    }

    private static long elapsed(long started) {
        return Math.max(0, (System.nanoTime() - started) / 1_000_000L);
    }

    static String label(String tool) {
        if (tool == null) return "工具调用";
        return switch (tool) {
            case "get_user_profile" -> "读取饮食档案";
            case "get_fridge_inventory" -> "查看冰箱食材";
            case "get_daily_nutrition" -> "查看今日饮食";
            case "get_meal_plan" -> "查看饮食计划";
            case "search_recipes" -> "查询菜谱";
            case "get_recipe_details" -> "读取菜谱详情";
            case "recommend_substitutions" -> "查找替代食材";
            case "create_shopping_list" -> "计算采购缺口";
            default -> "工具调用";
        };
    }

    // ---------- tools ----------

    Map<String, Object> profile(AiWorkbenchController.Context c) {
        Map<String, Object> data = new LinkedHashMap<>();
        if (c == null) return data;
        if (c.roleName() != null) data.put("roleName", c.roleName());
        if (c.goal() != null) data.put("goal", c.goal());
        if (c.budget() != null && !c.budget().isBlank()) data.put("budget", c.budget());
        if (c.habits() != null && !c.habits().isBlank()) data.put("habits", c.habits());
        if (c.profile() != null) data.put("profile", c.profile());
        if (c.likedIngredients() != null) data.put("liked", names(c.likedIngredients()));
        if (c.dislikedIngredients() != null) data.put("disliked", names(c.dislikedIngredients()));
        if (c.avoid() != null) data.put("avoid", names(c.avoid()));
        if (c.memories() != null) data.put("memories", c.memories().stream().map(AiWorkbenchController.Memory::content).limit(20).toList());
        return data;
    }

    Map<String, Object> inventory(AiWorkbenchController.Context c) {
        Map<String, Object> data = new LinkedHashMap<>();
        Map<Integer, Integer> stock = c == null || c.stockGrams() == null ? Map.of() : c.stockGrams();
        Map<Integer, String> catalog = new HashMap<>();
        for (Label item : db.ingredients()) catalog.put(item.id(), item.name());
        List<Map<String, Object>> items = new ArrayList<>();
        stock.entrySet().stream().sorted(Map.Entry.comparingByKey()).forEach(entry -> {
            if (entry.getKey() == null || entry.getValue() == null || entry.getValue() <= 0) return;
            String name = catalog.get(entry.getKey());
            if (name == null) return;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", entry.getKey()); row.put("name", name); row.put("grams", entry.getValue());
            items.add(row);
        });
        List<Map<String, Object>> custom = new ArrayList<>();
        if (c != null && c.customStock() != null) for (AiWorkbenchController.CustomStock item : c.customStock()) {
            if (item == null || item.name() == null || item.grams() == null || item.grams() <= 0) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("name", item.name()); row.put("grams", item.grams());
            custom.add(row);
        }
        data.put("items", items);
        data.put("custom", custom);
        data.put("summary", "目录食材 " + items.size() + " 种，自定义食材 " + custom.size() + " 种");
        return data;
    }

    Map<String, Object> nutrition(AiWorkbenchController.Context c) {
        Map<String, Object> data = new LinkedHashMap<>();
        List<AiWorkbenchController.TodayFood> foods = c == null || c.todayFoods() == null ? List.of() : c.todayFoods();
        Map<String, Integer> groupTotals = new LinkedHashMap<>();
        Map<String, Integer> mealTotals = new LinkedHashMap<>();
        for (AiWorkbenchController.TodayFood food : foods) {
            groupTotals.merge(food.group(), food.grams(), Integer::sum);
            mealTotals.merge(food.meal(), food.grams(), Integer::sum);
        }
        data.put("date", java.time.LocalDate.now().toString());
        data.put("foodCount", foods.size());
        data.put("groupTotals", groupTotals);
        data.put("mealTotals", mealTotals);
        data.put("foods", foods.stream().map(f -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("name", f.name()); row.put("meal", f.meal()); row.put("group", f.group()); row.put("grams", f.grams());
            return row;
        }).toList());
        if (c != null && c.nutrition() != null) data.put("providedNutrition", c.nutrition());
        data.put("kcalComputed", false);
        data.put("note", "当前只有食物重量记录，缺少经核对的食物成分数据，不推算热量或宏量营养素。");
        return data;
    }

    Map<String, Object> plan(AiWorkbenchController.Context c) {
        Map<String, Object> data = new LinkedHashMap<>();
        List<Map<String, Object>> entries = new ArrayList<>();
        String plan = c == null ? null : c.currentPlan();
        if (plan != null) {
            Matcher matcher = PLAN_LINE.matcher(plan);
            while (matcher.find()) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("date", matcher.group(1)); row.put("meal", matcher.group(2)); row.put("title", matcher.group(3).strip());
                entries.add(row);
                if (entries.size() >= 50) break;
            }
        }
        data.put("entries", entries);
        data.put("count", entries.size());
        if (entries.isEmpty()) data.put("note", "当前角色没有提供的饮食计划摘要。");
        return data;
    }

    List<Map<String, Object>> searchRecipes(Map<String, Object> args) {
        String query = stringArg(args, "query", 40, true);
        int limit = intArg(args, "limit", 1, 8, 5);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (RecipeKnowledgeBase.Document doc : knowledge.search(query, limit)) {
            Dish dish = db.dish(doc.recipeId());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", doc.recipeId()); row.put("title", doc.title()); row.put("kind", doc.kind());
            row.put("intro", doc.intro()); row.put("minutes", dish == null ? 0 : dish.minutes());
            rows.add(row);
        }
        return rows;
    }

    Map<String, Object> recipeDetails(Map<String, Object> args, int defaultServings) {
        int id = intArg(args, "recipeId", 1, Integer.MAX_VALUE, -1);
        int servings = intArg(args, "servings", 1, 12, defaultServings);
        Dish dish = db.dish(id);
        if (dish == null) throw new IllegalArgumentException("菜谱不存在");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", dish.id()); data.put("title", dish.title()); data.put("minutes", dish.minutes());
        data.put("intro", dish.intro()); data.put("servings", servings);
        data.put("ingredients", db.recipeLines(id, servings).stream().map(line -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", line.id()); row.put("name", line.name()); row.put("grams", line.grams()); row.put("role", line.role());
            return row;
        }).toList());
        data.put("tools", db.requiredTools(id));
        data.put("steps", db.steps(id));
        return data;
    }

    List<Map<String, Object>> substitutions(Map<String, Object> args) {
        int recipeId = intArg(args, "recipeId", 1, Integer.MAX_VALUE, -1);
        int ingredientId = intArg(args, "ingredientId", 1, Integer.MAX_VALUE, -1);
        if (db.dish(recipeId) == null) throw new IllegalArgumentException("菜谱不存在");
        boolean inRecipe = db.recipeLines(recipeId, 1).stream().anyMatch(line -> line.id() == ingredientId);
        if (!inRecipe) throw new IllegalArgumentException("该食材不在这道菜里");
        return db.options(recipeId, ingredientId).stream().map(option -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", option.targetId()); row.put("name", option.name());
            row.put("gramsPerPerson", option.gramsPerPerson()); row.put("note", option.note());
            return row;
        }).toList();
    }

    Map<String, Object> shoppingList(Map<String, Object> args, AiWorkbenchController.Context c, int defaultServings) {
        int servings = intArg(args, "servings", 1, 12, defaultServings);
        Object rawIds = args == null ? null : args.get("recipeIds");
        List<Integer> ids = new ArrayList<>();
        if (rawIds instanceof Collection<?> collection) {
            for (Object value : collection) {
                Integer id = asInt(value);
                if (id == null || id < 1) throw new IllegalArgumentException("菜谱编号无效");
                if (!ids.contains(id)) ids.add(id);
            }
        } else if (rawIds != null) {
            Integer id = asInt(rawIds);
            if (id == null || id < 1) throw new IllegalArgumentException("菜谱编号无效");
            ids.add(id);
        }
        if (ids.isEmpty() || ids.size() > 5) throw new IllegalArgumentException("需要 1 至 5 道菜谱");
        Map<Integer, Integer> stock = c == null || c.stockGrams() == null ? Map.of() : c.stockGrams();
        Map<Integer, Line> totals = new LinkedHashMap<>();
        for (int id : ids) {
            if (db.dish(id) == null) throw new IllegalArgumentException("菜谱不存在");
            for (Line line : db.items(id, servings))
                totals.merge(line.id(), line, (oldLine, next) -> new Line(oldLine.id(), oldLine.name(), oldLine.grams() + next.grams()));
        }
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Line line : totals.values()) {
            int have = Math.max(0, stock.getOrDefault(line.id(), 0));
            int buy = Math.max(0, line.grams() - have);
            if (buy <= 0) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", line.id()); row.put("name", line.name());
            row.put("requiredGrams", line.grams()); row.put("stockGrams", have); row.put("buyGrams", buy);
            rows.add(row);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("recipeIds", ids); data.put("servings", servings);
        data.put("items", rows); data.put("missingCount", rows.size());
        return data;
    }

    // ---------- helpers ----------

    private List<String> names(Collection<Integer> ids) {
        List<String> result = new ArrayList<>();
        for (Label item : db.ingredients()) if (ids.contains(item.id())) result.add(item.name());
        return result;
    }

    private static String stringArg(Map<String, Object> args, String key, int maxLength, boolean required) {
        Object value = args == null ? null : args.get(key);
        String text = value instanceof String s ? s.strip() : "";
        if (text.length() > maxLength) throw new IllegalArgumentException("参数过长");
        if (required && text.isEmpty()) throw new IllegalArgumentException("缺少参数 " + key);
        return text;
    }

    private static int intArg(Map<String, Object> args, String key, int min, int max, int fallback) {
        Object value = args == null ? null : args.get(key);
        if (value == null) {
            if (fallback < min || fallback > max) throw new IllegalArgumentException("缺少参数 " + key);
            return fallback;
        }
        Integer parsed = asInt(value);
        if (parsed == null || parsed < min || parsed > max) throw new IllegalArgumentException("参数 " + key + " 无效");
        return parsed;
    }

    private static Integer asInt(Object value) {
        if (value instanceof Integer i) return i;
        if (value instanceof Number n && n.doubleValue() == Math.rint(n.doubleValue())
                && n.doubleValue() >= Integer.MIN_VALUE && n.doubleValue() <= Integer.MAX_VALUE) return n.intValue();
        if (value instanceof String s && s.matches("\\d{1,9}")) return Integer.parseInt(s);
        return null;
    }
}