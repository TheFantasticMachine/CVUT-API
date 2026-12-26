package com.testgen.restapi.api.model;

import com.fasterxml.jackson.annotation.JsonAlias;
import java.util.List;

// Only accept editable fields. IDs, ownership and approval state belong to the server.
public record QuestionRequest(Integer categoryID, String assignment, Integer difficulty, List<Choice> answers) {
    public record Choice(String answerText, @JsonAlias("isCorrect") boolean correct) {}
}
