package com.agiliza.domain;

import jakarta.persistence.*;

@Entity @Table(name = "entrada")
public class InboxItem {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public String title;
}
