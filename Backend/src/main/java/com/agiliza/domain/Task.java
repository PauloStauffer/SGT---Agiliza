package com.agiliza.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity @Table(name = "tarefas")
public class Task {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "user_id", nullable = false) public User user;
  public String title;
  public String area;
  public Integer duration;
  public String priority;
  public String complexity;
  public String status;
  public LocalDate date;
  @Column(name = "start_time") public String startTime;
}
