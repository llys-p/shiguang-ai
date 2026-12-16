package cn.shiguang.kitchen;

import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;
import static cn.shiguang.kitchen.Models.*;

@RestController
@RequestMapping("/api")
class MenuController {
    private final MenuMapper db;
    private final SwapAdvisor advisor;
    private final PantryMatcher matcher;
    private final JdbcTemplate jdbc;
    private final GuestIdentity identity;

    MenuController(MenuMapper db, SwapAdvisor advisor, PantryMatcher matcher, JdbcTemplate jdbc, GuestIdentity identity) {
        this.db = db;
        this.advisor = advisor;
        this.matcher = matcher;
        this.jdbc = jdbc;
        this.identity = identity;
    }

    @GetMapping("/catalog")
    Catalog catalog() { return new Catalog(db.ingredients(), db.tools()); }

    @PostMapping("/recommendations")
    List<ScoredRecipe> recommend(@Valid @RequestBody Query q) {
        if (q.stockGrams() != null && q.stockGrams().entrySet().stream().anyMatch(e ->
                e.getKey() == null || e.getKey() < 1 || e.getValue() == null || e.getValue() < 0 || e.getValue() > 50000))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "库存数量无效");
        Set<Integer> must = q.mustUse() == null ? Set.of() : q.mustUse();
        if (!q.ingredients().containsAll(must) || !Collections.disjoint(must, q.avoid()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "必须使用的食材应已选中且不能为忌口");
        return matcher.match(new PantryMatcher.Request(q.servings(), q.ingredients(), q.tools(),
                q.avoid(), q.stockGrams(), q.priorityIngredients())).stream()
                .filter(recipe -> must.isEmpty() || db.recipeLines(recipe.dish().id(), 1).stream()
                        .map(RecipeLine::id).collect(java.util.stream.Collectors.toSet()).containsAll(must))
                .toList();
    }

    @GetMapping("/recipes/{id}")
    Detail detail(@PathVariable int id, @RequestParam(defaultValue="2") @Min(1) @Max(12) int servings,
                  @RequestHeader(value = "Authorization", required = false) String authorization) {
        Dish dish = db.dish(id);
        if (dish == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        List<Map<String, Object>> access = jdbc.queryForList(
                "SELECT source, status, owner_hash, deleted_at FROM recipe WHERE id=?", id);
        if (access.isEmpty() || access.get(0).get("deleted_at") != null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        String recipeSource = String.valueOf(access.get(0).get("source"));
        String status = String.valueOf(access.get(0).get("status"));
        if (!"SYSTEM".equals(recipeSource) && !"PUBLIC".equals(status)) {
            String owner = identity.optionalOwner(authorization);
            if (owner == null || !owner.equals(access.get(0).get("owner_hash")))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "菜谱不存在");
        }
        RecipeSource source = db.source(id);
        Tutorial tutorial = source == null ? null : new Tutorial(source.platform(), source.author(),
                "https://github.com/Anduin2017/HowToCook/blob/" + source.sourceRevision() + "/" + source.sourcePath());
        return new Detail(dish, servings, db.items(id, servings), db.requiredTools(id), db.steps(id),
                tutorial, source == null ? null : source.originalCalories(), source == null ? null : source.sourceNote());
    }

    @PostMapping("/recipes/{id}/substitutions")
    Suggestion substitute(@PathVariable int id, @Valid @RequestBody Swap q) {
        Detail recipe = detail(id, q.servings(), null);
        Line source = recipe.ingredients().stream().filter(l -> l.id() == q.sourceId()).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST));
        Set<Integer> remaining = new HashSet<>();
        for (Line line : recipe.ingredients())
            if (line.id() != source.id()) remaining.add(line.id());
        if (!Collections.disjoint(remaining, q.avoid())) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);

        var candidates = db.options(id, source.id()).stream()
                .filter(o -> !q.avoid().contains(o.targetId()) && !remaining.contains(o.targetId()))
                .sorted(Comparator.comparing(o -> !q.available().contains(o.targetId()))).toList();
        if (candidates.isEmpty()) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        var inPantry = candidates.stream().filter(o -> q.available().contains(o.targetId())).toList();
        var choice = advisor.choose(recipe.dish().title(), source, inPantry.isEmpty() ? candidates : inPantry);
        Option target = choice.option();
        var newDish = new Dish(id, recipe.dish().title().replace(source.name(), target.name()),
                recipe.dish().minutes(), target.note());
        var lines = recipe.ingredients().stream().map(i -> i.id() == source.id()
                ? new Line(target.targetId(), target.name(), target.gramsPerPerson() * q.servings()) : i).toList();
        var steps = db.revisedSteps(id, source.id(), target.targetId());
        return new Suggestion(choice.source(), target.note(), new Detail(newDish, q.servings(), lines, recipe.tools(), steps));
    }
}
