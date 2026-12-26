package com.testgen.restapi.api.controller;

import com.testgen.restapi.api.model.Question;
import com.testgen.restapi.api.model.QuestionRequest;
import com.testgen.restapi.api.model.QuestionView;
import com.testgen.restapi.api.model.User;
import com.testgen.restapi.api.service.QuestionService;
import com.testgen.restapi.api.service.UserService;
import jakarta.servlet.http.HttpSession;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/question")
public class QuestionApiController {
    private final QuestionService questions;
    private final UserService users;

    public QuestionApiController(QuestionService questions, UserService users) {
        this.questions = questions;
        this.users = users;
    }

    private User currentUser(HttpSession session) {
        User loggedIn = (User) session.getAttribute("currentUser");
        User user = loggedIn == null ? null : users.findById(loggedIn.getId());
        if (user == null) throw new ResponseStatusException(UNAUTHORIZED, "Přihlaste se prosím znovu.");
        return user;
    }

    @GetMapping("/get")
    public QuestionView get(@RequestParam int id, HttpSession session) {
        return questions.get(id, currentUser(session));
    }

    @GetMapping("/all")
    public List<QuestionView> all(HttpSession session) {
        return questions.browse(currentUser(session), null);
    }

    @GetMapping("/status/{status}")
    public List<QuestionView> byStatus(@PathVariable String status, HttpSession session) {
        return questions.browse(currentUser(session), status);
    }

    @GetMapping("/by-subject-id")
    public List<QuestionView> bySubject(@RequestParam int subjectId, HttpSession session) {
        return questions.bySubject(subjectId, currentUser(session));
    }

    @GetMapping("/by-subject-name")
    public List<QuestionView> bySubjectName(@RequestParam String subjectName, HttpSession session) {
        return questions.bySubjectName(subjectName, currentUser(session));
    }

    @GetMapping("/by-category-name")
    public List<QuestionView> byCategory(@RequestParam String categoryName, HttpSession session) {
        return questions.byCategoryName(categoryName, currentUser(session));
    }

    @PostMapping("/add")
    public Map<String, Object> add(@RequestBody QuestionRequest request, HttpSession session) {
        return saved(questions.submit(null, request, currentUser(session)));
    }

    @PutMapping("/{id}")
    public Map<String, Object> edit(@PathVariable int id, @RequestBody QuestionRequest request, HttpSession session) {
        return saved(questions.submit(id, request, currentUser(session)));
    }

    private Map<String, Object> saved(Question q) {
        return Map.of("status", "success", "questionID", q.getQuestionID(), "questionStatus", q.getStatus());
    }

    @PostMapping("/{id}/approve")
    @ResponseStatus(NO_CONTENT)
    public void approve(@PathVariable int id, HttpSession session) {
        questions.review(id, currentUser(session), true, null);
    }

    public record Feedback(String message) {}

    @PostMapping("/{id}/feedback")
    @ResponseStatus(NO_CONTENT)
    public void feedback(@PathVariable int id, @RequestBody Feedback feedback, HttpSession session) {
        questions.review(id, currentUser(session), false, feedback.message());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(NO_CONTENT)
    public void delete(@PathVariable int id, HttpSession session) {
        questions.delete(id, currentUser(session));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> requestError(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("error", e.getReason()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<?> constraintError() {
        return ResponseEntity.status(CONFLICT).body(Map.of("error",
                "Databáze změnu odmítla. Zkontrolujte vazby na další záznamy a omezení tabulek."));
    }
}
