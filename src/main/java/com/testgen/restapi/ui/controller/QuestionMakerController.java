package com.testgen.restapi.ui.controller;

import com.testgen.restapi.api.repo.CategoryRepo;
import com.testgen.restapi.api.repo.SubjectRepo;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.Comparator;
import java.util.Map;
import java.util.stream.Collectors;

@Controller
public class QuestionMakerController {
    private final CategoryRepo categories;
    private final SubjectRepo subjects;

    public QuestionMakerController(CategoryRepo categories, SubjectRepo subjects) {
        this.categories = categories;
        this.subjects = subjects;
    }

    public record CategoryOption(int id, String label) {}

    @GetMapping("/question_maker")
    public String questionMaker(Model model, HttpSession session) {
        if (session.getAttribute("currentUser") == null) return "redirect:/login";
        Map<Integer, String> names = subjects.findAll().stream()
                .collect(Collectors.toMap(s -> s.getSubjectID(),
                        s -> s.getSubjectName() == null ? "#" + s.getSubjectID() : s.getSubjectName()));
        model.addAttribute("categories", categories.findAll().stream()
                .filter(c -> names.containsKey(c.getSubjectID()))
                .map(c -> new CategoryOption(c.getCategoryID(),
                        names.get(c.getSubjectID()) + " / " + c.getCategoryName()))
                .sorted(Comparator.comparing(CategoryOption::label)).toList());
        return "question_maker";
    }
}
