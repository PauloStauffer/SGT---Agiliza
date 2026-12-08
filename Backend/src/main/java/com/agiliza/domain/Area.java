package com.agiliza.domain;

import jakarta.persistence.*;

@Entity @Table(name = "areas")
public class Area {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public String name;
}
