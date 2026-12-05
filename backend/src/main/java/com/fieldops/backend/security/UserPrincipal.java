package com.fieldops.backend.security;

import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * Lightweight authenticated principal stored inside Spring Security's SecurityContext.
 * Carrying userId and role directly in the principal avoids an extra DB lookup on every request.
 */
public record UserPrincipal(
        Long id,
        String email,
        String fullName,
        Role role
) implements UserDetails {

    public static UserPrincipal from(User user) {
        return new UserPrincipal(user.getId(), user.getEmail(), user.getFullName(), user.getRole());
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() {
        return "";
    }

    @Override
    public String getUsername() {
        return email;
    }
}
