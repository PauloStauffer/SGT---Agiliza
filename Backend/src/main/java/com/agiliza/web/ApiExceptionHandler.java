package com.agiliza.web;

import java.util.Map;
import java.util.NoSuchElementException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {
  private ResponseEntity<Map<String, String>> body(HttpStatus s, String msg) {
    return ResponseEntity.status(s).body(Map.of("error", msg));
  }
  @ExceptionHandler(NoSuchElementException.class)
  ResponseEntity<Map<String, String>> notFound() { return body(HttpStatus.NOT_FOUND, "Registro não encontrado."); }
  @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class, IllegalArgumentException.class, java.time.format.DateTimeParseException.class})
  ResponseEntity<Map<String, String>> invalid(Exception e) { return body(HttpStatus.BAD_REQUEST, "Dados inválidos."); }
  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<Map<String, String>> conflict() { return body(HttpStatus.CONFLICT, "Conflito com dados existentes."); }
}
