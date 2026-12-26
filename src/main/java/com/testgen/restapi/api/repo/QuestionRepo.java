package com.testgen.restapi.api.repo;

import com.testgen.restapi.api.model.Question;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface QuestionRepo extends JpaRepository<Question, Integer> {
    @EntityGraph(attributePaths = "answers")
    List<Question> findAllByOrderByQuestionIDDesc();

    @EntityGraph(attributePaths = "answers")
    List<Question> findByStatusOrderByQuestionIDDesc(String status);

    @EntityGraph(attributePaths = "answers")
    List<Question> findByCategoryIDInAndStatusOrderByQuestionIDDesc(Collection<Integer> categories, String status);

    // Lock just this question in the service transaction. Some MySQL servers
    // resolve Hibernate's "FOR UPDATE OF <alias>" as a literal table name.
    @Query(value = "SELECT * FROM questions WHERE question_id = :id FOR UPDATE", nativeQuery = true)
    Optional<Question> findForUpdateByQuestionID(@Param("id") Integer questionID);
}

