package com.testgen.restapi.api.service;

import com.testgen.restapi.api.model.*;
import com.testgen.restapi.api.repo.CategoryRepo;
import com.testgen.restapi.api.repo.QuestionRepo;
import com.testgen.restapi.api.repo.SubjectRepo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.*;

@Service
@Transactional(readOnly = true)
public class QuestionService {
    private final QuestionRepo questions;
    private final CategoryRepo categories;
    private final SubjectRepo subjects;

    public QuestionService(QuestionRepo questions, CategoryRepo categories, SubjectRepo subjects) {
        this.questions = questions;
        this.categories = categories;
        this.subjects = subjects;
    }

    public List<QuestionView> browse(User user, String status) {
        return describe(status == null ? questions.findAllByOrderByQuestionIDDesc()
                : questions.findByStatusOrderByQuestionIDDesc(status), user);
    }

    public QuestionView get(int id, User user) {
        return describe(List.of(questions.findById(id).orElseThrow(this::missing)), user).getFirst();
    }

    public List<QuestionView> bySubject(int id, User user) {
        return available(categories.findBySubjectID(id), user);
    }

    public List<QuestionView> bySubjectName(String name, User user) {
        Subject subject = subjects.findBySubjectName(name);
        return subject == null ? List.of() : bySubject(subject.getSubjectID(), user);
    }

    public List<QuestionView> byCategoryName(String name, User user) {
        return available(categories.findByCategoryName(name), user);
    }

    private List<QuestionView> available(List<Category> group, User user) {
        if (group.isEmpty()) return List.of();
        var ids = group.stream().map(Category::getCategoryID).toList();
        return describe(questions.findByCategoryIDInAndStatusOrderByQuestionIDDesc(ids, "APPROVED"), user)
                .stream().filter(QuestionView::ready).toList();
    }

    // Keep orphaned questions visible in the bank, even when their category or subject is missing.
    private List<QuestionView> describe(List<Question> rows, User user) {
        if (rows.isEmpty()) return List.of();
        var categoryIds = rows.stream().map(Question::getCategoryID).filter(Objects::nonNull).distinct().toList();
        Map<Integer, Category> groups = categories.findAllById(categoryIds).stream()
                .collect(Collectors.toMap(Category::getCategoryID, Function.identity()));
        var subjectIds = groups.values().stream().map(Category::getSubjectID).distinct().toList();
        Map<Integer, Subject> courses = subjects.findAllById(subjectIds).stream()
                .collect(Collectors.toMap(Subject::getSubjectID, Function.identity()));

        return rows.stream().map(q -> {
            Category category = groups.get(q.getCategoryID());
            Subject subject = category == null ? null : courses.get(category.getSubjectID());
            String issue = problem(q, subject);
            boolean mine = user.getId().equals(q.getUserID());
            boolean reviewer = manages(user, subject);
            return new QuestionView(q.getQuestionID(), q.getUserID(), q.getParentID(), q.getAssignment(),
                    q.getDifficulty(), q.getCategoryID(), category == null ? null : category.getCategoryName(),
                    subject == null ? null : subject.getSubjectID(), subject == null ? null : subject.getSubjectName(),
                    subject == null ? null : subject.getAdminID(), q.getStatus(), q.getReviewMessage(),
                    List.copyOf(q.getAnswers()), issue, "APPROVED".equals(q.getStatus()) && issue == null,
                    mine, reviewer, mine || reviewer, mine || isAdmin(user));
        }).toList();
    }

    private boolean isAdmin(User user) {
        return "ADMIN".equalsIgnoreCase(user.getRole());
    }

    private boolean manages(User user, Subject subject) {
        return isAdmin(user) || (subject != null && user.getId().equals(subject.getAdminID()));
    }

    private Subject subjectOf(Question q) {
        if (q.getCategoryID() == null) return null;
        return categories.findById(q.getCategoryID())
                .flatMap(c -> subjects.findById(c.getSubjectID())).orElse(null);
    }

    // The test builder needs one correct option and three selectable distractors.
    private String problem(Question q, Subject subject) {
        if (subject == null) return "Chybí platná kategorie nebo její předmět.";
        if (q.getAssignment() == null || q.getAssignment().isBlank()) return "Doplňte zadání otázky.";
        if (q.getDifficulty() == null || q.getDifficulty() < 1 || q.getDifficulty() > 10)
            return "Obtížnost musí být od 1 do 10.";
        var answers = q.getAnswers();
        if (answers.size() < 4 || answers.size() > 10) return "Otázka musí mít 4 až 10 odpovědí.";
        if (answers.stream().anyMatch(a -> a.getAnswerText() == null || a.getAnswerText().isBlank()))
            return "Doplňte text všech odpovědí.";
        if (answers.stream().filter(Answer::isCorrect).count() != 1)
            return "Označte právě jednu správnou odpověď.";
        return null;
    }

    @Transactional
    public Question submit(Integer id, QuestionRequest input, User user) {
        Question q = id == null ? new Question() : locked(id);
        if (id == null) q.setUserID(user.getId());
        if (!user.getId().equals(q.getUserID()) && !isAdmin(user)) throw forbidden();

        q.setAssignment(input.assignment() == null ? "" : input.assignment().strip());
        q.setCategoryID(input.categoryID());
        q.setDifficulty(input.difficulty());
        q.setStatus("PENDING");
        q.setReviewMessage(null);
        q.getAnswers().clear();
        if (input.answers() == null || input.answers().size() > 10)
            throw new ResponseStatusException(BAD_REQUEST, "Otázka musí mít 4 až 10 odpovědí.");
        for (var option : input.answers()) {
            if (option == null || option.answerText() == null)
                throw new ResponseStatusException(BAD_REQUEST, "Doplňte text všech odpovědí.");
            q.addAnswer(new Answer(option.answerText().strip(), option.correct()));
        }
        String issue = problem(q, subjectOf(q));
        if (issue != null) throw new ResponseStatusException(BAD_REQUEST, issue);
        return questions.saveAndFlush(q);
    }

    @Transactional
    public void review(int id, User user, boolean approve, String message) {
        Question q = locked(id);
        Subject subject = subjectOf(q);
        if (!manages(user, subject)) throw forbidden();
        if (!"PENDING".equals(q.getStatus()))
            throw new ResponseStatusException(CONFLICT, "Otázka už nečeká na schválení. Obnovte seznam.");
        if (approve) {
            String issue = problem(q, subject);
            if (issue != null) throw new ResponseStatusException(CONFLICT, issue);
            q.setStatus("APPROVED");
            q.setReviewMessage(null);
        } else {
            if (message == null || message.isBlank())
                throw new ResponseStatusException(BAD_REQUEST, "Napište, co má autor upravit.");
            q.setStatus("REJECTED");
            q.setReviewMessage(message.strip());
        }
    }

    @Transactional
    public void delete(int id, User user) {
        Question q = locked(id);
        if (!user.getId().equals(q.getUserID()) && !manages(user, subjectOf(q))) throw forbidden();
        // Entity removal cascades to its own answers. Saved tests keep their JSON snapshots.
        questions.delete(q);
        questions.flush();
    }

    private Question locked(int id) {
        return questions.findForUpdateByQuestionID(id).orElseThrow(this::missing);
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(NOT_FOUND, "Otázka nebyla nalezena.");
    }

    private ResponseStatusException forbidden() {
        return new ResponseStatusException(FORBIDDEN, "K této akci nemáte oprávnění.");
    }
}
