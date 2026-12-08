package com.petnet.petnet.security;

import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.User.repository.UserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return userRepository.findByEmail(email).map(u -> { u.setLojista(userRepository.temPetshop(u.getId())); return u; })
                .orElseThrow(() -> new NotFoundException("Usuário não encontrado: " + email));
    }
}