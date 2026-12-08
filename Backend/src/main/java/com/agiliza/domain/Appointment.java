package com.agiliza.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity @Table(name = "compromissos")
public class Appointment {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public String title;
  public String area;
  public LocalDate date;
  @Column(name = "start_time") public String startTime;
  @Column(name = "end_time") public String endTime;
}
