package com.geolog.controller;

import com.geolog.dto.ApiResponse;
import com.geolog.entity.SysUser;
import com.geolog.repository.SysUserRepository;
import com.geolog.security.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final SysUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @Value("${app.demo-mode}")
    private boolean demoMode;

    public AuthController(SysUserRepository userRepo, PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<Map<String, Object>>> login(@RequestBody Map<String, String> body) {
        String username = body.get("username");
        String password = body.get("password");

        Optional<SysUser> opt = userRepo.findByUsername(username);
        if (opt.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.error(40001, "用户名或密码错误"));
        }
        SysUser user = opt.get();
        if ("DISABLED".equals(user.getStatus())) {
            return ResponseEntity.ok(ApiResponse.error(40002, "账号已被禁用"));
        }
        if (!passwordEncoder.matches(password, user.getPassword())) {
            return ResponseEntity.ok(ApiResponse.error(40001, "用户名或密码错误"));
        }

        String token = jwtUtil.generateToken(user.getUsername(), user.getRole(), false);
        Map<String, Object> data = Map.of(
                "token", token,
                "user", Map.of(
                        "id", user.getId(),
                        "username", user.getRealName() != null ? user.getRealName() : user.getUsername(),
                        "role", user.getRole(),
                        "isDemo", false
                )
        );
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<Map<String, String>>> register(@RequestBody Map<String, String> body) {
        String username = body.get("username");
        String realName = body.getOrDefault("realName", "");
        String email = body.getOrDefault("email", "");
        String password = body.get("password");

        if (username == null || username.length() < 3 || username.length() > 20) {
            return ResponseEntity.ok(ApiResponse.error(40003, "用户名需为3-20位"));
        }
        if (userRepo.existsByUsername(username)) {
            return ResponseEntity.ok(ApiResponse.error(40004, "用户名已被使用"));
        }

        SysUser user = new SysUser();
        user.setUsername(username);
        user.setRealName(realName);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole("USER");
        user.setStatus("ACTIVE");
        userRepo.save(user);

        return ResponseEntity.ok(ApiResponse.success(Map.of("id", String.valueOf(user.getId()))));
    }

    @PostMapping("/quick-login")
    public ResponseEntity<ApiResponse<Map<String, Object>>> quickLogin(@RequestBody Map<String, String> body) {
        if (!demoMode) {
            return ResponseEntity.ok(ApiResponse.error(40005, "演示模式未开启"));
        }
        String role = body.getOrDefault("role", "user");
        String username = "admin".equals(role) ? "系统管理员" : "张伟（录井工程师）";
        String token = jwtUtil.generateToken(username, role.toUpperCase(), true);

        Map<String, Object> data = Map.of(
                "token", token,
                "user", Map.of(
                        "username", username,
                        "role", role.toUpperCase(),
                        "isDemo", true
                )
        );
        return ResponseEntity.ok(ApiResponse.success(data));
    }
}
