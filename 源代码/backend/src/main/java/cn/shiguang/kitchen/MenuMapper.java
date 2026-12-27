package cn.shiguang.kitchen;

import java.util.*;
import org.apache.ibatis.annotations.*;
import static cn.shiguang.kitchen.Models.*;

@Mapper
interface MenuMapper {
    record RecipeLineRow(int recipeId, int id, String name, int grams, IngredientRole role) {}
    record SwapRow(int recipeId, int sourceId, int targetId, String name, int gramsPerPerson, String note) {}

    @Select("""
        SELECT s.recipe_id, s.source_id, s.target_id, i.name, s.grams_per_person, s.note
        FROM swap_option s JOIN ingredient i ON i.id=s.target_id
        ORDER BY s.recipe_id, s.source_id, s.target_id
        """)
    List<SwapRow> allSwaps();

    default Map<Integer, List<RecipeLine>> linesByDish(List<Integer> ids, int servings) {
        Map<Integer, List<RecipeLine>> lines = new HashMap<>();
        if (!ids.isEmpty()) for (RecipeLineRow row : recipeLinesBatch(ids, servings))
            lines.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>())
                    .add(new RecipeLine(row.id(), row.name(), row.grams(), row.role()));
        return lines;
    }

    record ToolRow(int recipeId, int id, String name) {}
    record StepRow(int recipeId, String instruction) {}

    @Select("SELECT id, name FROM ingredient ORDER BY id")
    List<Label> ingredients();

    @Select("SELECT id, name FROM cookware ORDER BY id")
    List<Label> tools();

    @Select("""
        SELECT id, title, minutes, intro FROM recipe
        WHERE deleted_at IS NULL AND (source='SYSTEM' OR status='PUBLIC')
        ORDER BY id
        """)
    List<Dish> dishes();

    @Select("SELECT id, title, minutes, intro FROM recipe WHERE id=#{id}")
    Dish dish(int id);

    @Select("SELECT recipe_id, kind, keywords, source_ref FROM recipe_knowledge ORDER BY recipe_id")
    List<RecipeKnowledgeBase.Entry> knowledgeEntries();

    @Select("SELECT recipe_id, flavor FROM recipe_flavor_option")
    List<RecipeKnowledgeBase.FlavorTag> knowledgeFlavors();

    @Select("""
        SELECT i.id, i.name, r.grams_per_person * #{servings} AS grams
        FROM recipe_item r JOIN ingredient i ON i.id=r.ingredient_id
        WHERE r.recipe_id=#{id} ORDER BY i.id
        """)
    List<Line> items(@Param("id") int id, @Param("servings") int servings);

    @Select("""
        SELECT i.id, i.name, r.grams_per_person * #{servings} AS grams, r.role AS role
        FROM recipe_item r JOIN ingredient i ON i.id=r.ingredient_id
        WHERE r.recipe_id=#{id} ORDER BY i.id
        """)
    List<RecipeLine> recipeLines(@Param("id") int id, @Param("servings") int servings);

    @Select({"<script>",
        "SELECT r.recipe_id, i.id, i.name, r.grams_per_person * #{servings} AS grams, r.role AS role",
        "FROM recipe_item r JOIN ingredient i ON i.id=r.ingredient_id",
        "WHERE r.recipe_id IN <foreach collection='ids' item='id' open='(' separator=',' close=')'>#{id}</foreach>",
        "ORDER BY r.recipe_id, i.id", "</script>"})
    List<RecipeLineRow> recipeLinesBatch(@Param("ids") List<Integer> ids, @Param("servings") int servings);

    @Select("""
        SELECT f.flavor, f.ingredient_id, i.name AS ingredient_name,
               f.grams_per_person, f.instruction
        FROM recipe_flavor_option f JOIN ingredient i ON i.id=f.ingredient_id
        WHERE f.recipe_id=#{id} ORDER BY f.flavor
        """)
    List<FlavorOption> flavorOptions(int id);

    record FlavorRow(int recipeId, String flavor, int ingredientId, String ingredientName,
                     int gramsPerPerson, String instruction) {}

    @Select({"<script>",
        "SELECT f.recipe_id, f.flavor, f.ingredient_id, i.name AS ingredient_name, f.grams_per_person, f.instruction",
        "FROM recipe_flavor_option f JOIN ingredient i ON i.id=f.ingredient_id",
        "WHERE f.recipe_id IN <foreach collection='ids' item='id' open='(' separator=',' close=')'>#{id}</foreach>",
        "ORDER BY f.recipe_id, f.flavor", "</script>"})
    List<FlavorRow> flavorOptionsBatch(@Param("ids") List<Integer> ids);

    default Map<Integer, List<FlavorOption>> flavorsByDish(List<Integer> ids) {
        Map<Integer, List<FlavorOption>> result = new HashMap<>();
        if (!ids.isEmpty()) for (var row : flavorOptionsBatch(ids))
            result.computeIfAbsent(row.recipeId(), ignored -> new ArrayList<>()).add(new FlavorOption(
                    row.flavor(), row.ingredientId(), row.ingredientName(), row.gramsPerPerson(), row.instruction()));
        return result;
    }

    @Select("""
        SELECT t.id, t.name FROM recipe_tool r JOIN cookware t ON t.id=r.tool_id
        WHERE r.recipe_id=#{id} ORDER BY t.id
        """)
    List<Label> requiredTools(int id);

    @Select({"<script>",
        "SELECT r.recipe_id, t.id, t.name FROM recipe_tool r JOIN cookware t ON t.id=r.tool_id",
        "WHERE r.recipe_id IN <foreach collection='ids' item='id' open='(' separator=',' close=')'>#{id}</foreach>",
        "ORDER BY r.recipe_id, t.id", "</script>"})
    List<ToolRow> requiredToolsBatch(@Param("ids") List<Integer> ids);

    @Select("SELECT instruction FROM recipe_step WHERE recipe_id=#{id} ORDER BY position_no")
    List<String> steps(int id);

    @Select({"<script>",
        "SELECT recipe_id, instruction FROM recipe_step",
        "WHERE recipe_id IN <foreach collection='ids' item='id' open='(' separator=',' close=')'>#{id}</foreach>",
        "ORDER BY recipe_id, position_no", "</script>"})
    List<StepRow> stepsBatch(@Param("ids") List<Integer> ids);

    @Select("""
        SELECT platform, author, source_path, source_revision, original_calories, source_note
        FROM recipe_source WHERE recipe_id=#{id}
        """)
    RecipeSource source(int id);

    @Select("""
        SELECT s.target_id, i.name, s.grams_per_person, s.note FROM swap_option s
        JOIN ingredient i ON i.id=s.target_id WHERE s.recipe_id=#{id} AND s.source_id=#{source}
        ORDER BY s.target_id
        """)
    List<Option> options(@Param("id") int id, @Param("source") int source);

    @Select("""
        SELECT COALESCE(v.instruction, REPLACE(s.instruction, i.name, t.name)) AS instruction
        FROM recipe_step s JOIN ingredient i ON i.id=#{source} JOIN ingredient t ON t.id=#{target}
        LEFT JOIN swap_step v ON v.recipe_id=s.recipe_id AND v.position_no=s.position_no
            AND v.source_id=i.id AND v.target_id=t.id
        WHERE s.recipe_id=#{id} ORDER BY s.position_no
        """)
    List<String> revisedSteps(@Param("id") int id, @Param("source") int source, @Param("target") int target);
}
