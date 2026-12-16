package cn.shiguang.kitchen;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 后端营养核算：只使用 ingredient_nutrition 中收录的参考值。
 * 没有收录的食材标记为未知并单列，不按 0 计入，也不由模型编造数字。
 */
@Component
class RecipeNutritionService {
    record LineInput(String name, Integer grams) {}
    record Item(String name, Integer grams, boolean known, BigDecimal kcal,
                BigDecimal proteinGrams, BigDecimal fatGrams, BigDecimal carbsGrams) {}
    record Result(Integer kcal, BigDecimal proteinGrams, BigDecimal fatGrams, BigDecimal carbsGrams,
                  boolean complete, boolean partial, List<Item> items, List<String> missing) {}

    private record Reference(BigDecimal kcal, BigDecimal protein, BigDecimal fat, BigDecimal carbs) {}

    /** 常见叫法映射到食材库标准名，只做同义归一，不做近似猜测。 */
    private static final Map<String, String> ALIASES = Map.ofEntries(
            Map.entry("番茄", "番茄"), Map.entry("西红柿", "番茄"),
            Map.entry("鸡蛋", "鸡蛋"), Map.entry("蛋", "鸡蛋"), Map.entry("蛋液", "鸡蛋"), Map.entry("鸡蛋液", "鸡蛋"),
            Map.entry("土豆", "土豆"), Map.entry("马铃薯", "土豆"),
            Map.entry("豆腐", "豆腐"), Map.entry("老豆腐", "豆腐"), Map.entry("嫩豆腐", "豆腐"),
            Map.entry("北豆腐", "豆腐"), Map.entry("南豆腐", "豆腐"), Map.entry("内酯豆腐", "豆腐"),
            Map.entry("大葱", "小葱"), Map.entry("葱", "小葱"), Map.entry("香葱", "小葱"), Map.entry("葱花", "小葱"),
            Map.entry("大蒜", "大蒜"), Map.entry("蒜", "大蒜"), Map.entry("蒜瓣", "大蒜"), Map.entry("蒜末", "大蒜"), Map.entry("蒜蓉", "大蒜"),
            Map.entry("生姜", "生姜"), Map.entry("姜", "生姜"), Map.entry("姜片", "生姜"), Map.entry("姜末", "生姜"),
            Map.entry("食用油", "食用油"), Map.entry("油", "食用油"), Map.entry("植物油", "食用油"),
            Map.entry("菜籽油", "食用油"), Map.entry("花生油", "食用油"), Map.entry("玉米油", "食用油"),
            Map.entry("橄榄油", "食用油"), Map.entry("色拉油", "食用油"),
            Map.entry("食盐", "食盐"), Map.entry("盐", "食盐"), Map.entry("精盐", "食盐"), Map.entry("细盐", "食盐"),
            Map.entry("酱油", "酱油"), Map.entry("生抽", "酱油"), Map.entry("老抽", "酱油"), Map.entry("味极鲜", "酱油"),
            Map.entry("蚝油", "蚝油"),
            Map.entry("淀粉", "淀粉"), Map.entry("玉米淀粉", "淀粉"), Map.entry("土豆淀粉", "淀粉"),
            Map.entry("生粉", "淀粉"), Map.entry("水淀粉", "淀粉"),
            Map.entry("清水", "清水"), Map.entry("水", "清水"), Map.entry("凉水", "清水"),
            Map.entry("温水", "清水"), Map.entry("开水", "清水"),
            Map.entry("白砂糖", "白砂糖"), Map.entry("白糖", "白砂糖"), Map.entry("糖", "白砂糖"), Map.entry("冰糖", "白砂糖"),
            Map.entry("虾", "虾仁"), Map.entry("虾仁", "虾仁"), Map.entry("鲜虾", "虾仁"));

    private final JdbcTemplate jdbc;

    RecipeNutritionService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    private static String normalizeName(String raw) {
        String name = raw == null ? "" : raw.strip();
        name = name.replaceAll("[（(].*?[）)]", "");
        name = name.replaceAll("\\s+", "");
        String alias = ALIASES.get(name);
        return alias == null ? name : alias;
    }

    Result compute(List<LineInput> lines, int servings) {
        int safeServings = Math.max(1, servings);
        Map<String, Reference> references = new LinkedHashMap<>();
        jdbc.query("""
                SELECT i.name, n.kcal, n.protein_g, n.fat_g, n.carbs_g
                FROM ingredient i JOIN ingredient_nutrition n ON n.ingredient_id = i.id
                ORDER BY i.id
                """, rs -> {
            references.put(rs.getString("name"), new Reference(
                    rs.getBigDecimal("kcal"), rs.getBigDecimal("protein_g"),
                    rs.getBigDecimal("fat_g"), rs.getBigDecimal("carbs_g")));
        });
        BigDecimal kcal = BigDecimal.ZERO, protein = BigDecimal.ZERO, fat = BigDecimal.ZERO, carbs = BigDecimal.ZERO;
        List<Item> items = new ArrayList<>();
        List<String> missing = new ArrayList<>();
        boolean anyKnown = false;
        for (LineInput line : lines == null ? List.<LineInput>of() : lines) {
            if (line == null || line.name() == null || line.name().isBlank()) continue;
            String name = line.name().strip();
            int grams = line.grams() == null ? 0 : Math.max(0, line.grams());
            BigDecimal perServing = BigDecimal.valueOf(grams)
                    .divide(BigDecimal.valueOf(safeServings), 4, RoundingMode.HALF_UP);
            Reference ref = references.get(name);
            if (ref == null) ref = references.get(normalizeName(name));
            if (ref == null) {
                if (!missing.contains(name)) missing.add(name);
                items.add(new Item(name, grams, false, null, null, null, null));
                continue;
            }
            anyKnown = true;
            BigDecimal factor = perServing.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP);
            BigDecimal itemKcal = ref.kcal().multiply(factor);
            BigDecimal itemProtein = ref.protein().multiply(factor);
            BigDecimal itemFat = ref.fat().multiply(factor);
            BigDecimal itemCarbs = ref.carbs().multiply(factor);
            kcal = kcal.add(itemKcal);
            protein = protein.add(itemProtein);
            fat = fat.add(itemFat);
            carbs = carbs.add(itemCarbs);
            items.add(new Item(name, grams, true, round1(itemKcal), round1(itemProtein),
                    round1(itemFat), round1(itemCarbs)));
        }
        if (!anyKnown) {
            return new Result(null, null, null, null, missing.isEmpty(), !missing.isEmpty(), items, missing);
        }
        return new Result(kcal.setScale(0, RoundingMode.HALF_UP).intValue(),
                round1(protein), round1(fat), round1(carbs),
                missing.isEmpty(), !missing.isEmpty(), items, missing);
    }

    private static BigDecimal round1(BigDecimal value) {
        return value.setScale(1, RoundingMode.HALF_UP);
    }
}