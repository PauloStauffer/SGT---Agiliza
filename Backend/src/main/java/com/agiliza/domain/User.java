package com.agiliza.domain;

import jakarta.persistence.*;

/** User profile; authentication remains a separate concern. */
@Entity @Table(name = "usuario")
public class User {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  public String name;
  public String email;
  public String energy;
  @Column(name = "email_notifications") public Boolean emailNotifications;
}
