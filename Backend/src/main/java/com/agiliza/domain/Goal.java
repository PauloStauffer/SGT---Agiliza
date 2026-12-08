package com.agiliza.domain;

import jakarta.persistence.*;

@Entity @Table(name = "metas")
public class Goal {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public String title;
  public String area;
  public String target;
}
