package com.geolog.controller;

import com.geolog.dto.ApiResponse;
import com.geolog.entity.KbTerm;
import com.geolog.repository.KbTermRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/terms")
public class TermController {

    private final KbTermRepository termRepo;

    public TermController(KbTermRepository termRepo) {
        this.termRepo = termRepo;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {

        PageRequest pr = PageRequest.of(page, size);
        Page<KbTerm> result;

        if (keyword != null && !keyword.isEmpty()) {
            if (category != null && !category.isEmpty() && !"全部".equals(category)) {
                result = termRepo.searchByCategory(keyword, category, pr);
            } else {
                result = termRepo.search(keyword, pr);
            }
        } else if (category != null && !category.isEmpty() && !"全部".equals(category)) {
            result = termRepo.findByCategory(category, pr);
        } else {
            result = termRepo.findAll(pr);
        }

        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "list", result.getContent(),
                "total", result.getTotalElements(),
                "page", page
        )));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<KbTerm>> create(@RequestBody KbTerm term) {
        return ResponseEntity.ok(ApiResponse.success(termRepo.save(term)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<KbTerm>> update(@PathVariable Long id, @RequestBody KbTerm term) {
        term.setId(id);
        return ResponseEntity.ok(ApiResponse.success(termRepo.save(term)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        termRepo.deleteById(id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
