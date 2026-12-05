package com.fieldops.backend.repository;

import com.fieldops.backend.model.Technician;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TechnicianRepository extends JpaRepository<Technician, Long> {

    Optional<Technician> findByUserId(Long userId);

    // @EntityGraph fetches the linked User in one JOIN query instead of N+1 lazy selects
    @EntityGraph(attributePaths = "user")
    List<Technician> findByAvailableTrue();

    @EntityGraph(attributePaths = "user")
    List<Technician> findByAvailableTrueAndSpecialtyIgnoreCase(String specialty);
}
