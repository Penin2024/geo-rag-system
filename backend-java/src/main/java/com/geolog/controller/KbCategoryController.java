package com.geolog.controller;

import com.geolog.dto.ApiResponse;
import com.geolog.entity.KbCategory;
import com.geolog.repository.KbCategoryRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/kb/categories")
public class KbCategoryController {

    private final KbCategoryRepository catRepo;

    public KbCategoryController(KbCategoryRepository catRepo) {
        this.catRepo = catRepo;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<KbCategory>>> list() {
        return ResponseEntity.ok(ApiResponse.success(catRepo.findAll()));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<KbCategory>> create(@RequestBody KbCategory cat) {
        return ResponseEntity.ok(ApiResponse.success(catRepo.save(cat)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<KbCategory>> update(@PathVariable Long id, @RequestBody KbCategory cat) {
        cat.setId(id);
        return ResponseEntity.ok(ApiResponse.success(catRepo.save(cat)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        catRepo.deleteById(id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
