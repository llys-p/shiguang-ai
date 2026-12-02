package cn.shiguang.kitchen;

import java.util.List;
import org.springframework.web.bind.annotation.*;

/** Inspectable, read-only view of the local recipe knowledge base. */
@RestController
@RequestMapping("/api/knowledge")
class KnowledgeController {
    private final RecipeKnowledgeBase knowledge;

    KnowledgeController(MenuMapper db) { this.knowledge = new RecipeKnowledgeBase(db); }

    @GetMapping("/recipes")
    List<RecipeKnowledgeBase.Document> recipes(@RequestParam(defaultValue = "") String query) {
        return knowledge.search(query.length() > 100 ? query.substring(0, 100) : query, 100);
    }
}
