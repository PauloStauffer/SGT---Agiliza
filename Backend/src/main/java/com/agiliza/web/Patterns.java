package com.agiliza.web;

public final class Patterns {
  private Patterns() {}
  public static final String DATE = "^\\d{4}-\\d{2}-\\d{2}$";
  public static final String TIME = "^([01]\\d|2[0-3]):[0-5]\\d$";
  public static final String TIME_OR_EMPTY = "^(([01]\\d|2[0-3]):[0-5]\\d)?$";
  public static final String PRIORITY = "Muito alta|Alta|Média|Baixa";
  public static final String LEVEL = "Baixa|Média|Alta";
  public static final String STATUS = "Não iniciada|Em andamento|Pausada|Concluída";
}
