package com.petnet.petnet.User.service;
import com.petnet.petnet.Exception.ForbiddenException;
import com.petnet.petnet.Exception.NotFoundException;
import com.petnet.petnet.Exception.RulesException;
import com.petnet.petnet.User.model.User;
import com.petnet.petnet.User.repository.UserRepository;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    // Injeção de Dependência via Construtor (Boa prática recomendada)
    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public List<User> showAllUsers() {
        return List.of(buscarPorId(SecurityUtils.getAuthenticatedUser().getId()));
    }

    public User buscarPorId(Long id) {
        if(!SecurityUtils.getAuthenticatedUser().getId().equals(id))throw new ForbiddenException("Perfil de outra conta.");
        return userRepository.findById(id).map(u -> { u.setLojista(userRepository.temPetshop(u.getId())); return u; })
                .orElseThrow(() -> new NotFoundException("Usuario não encontrado com o ID: " + id));
    }

    @Transactional
    public User salvar(User user) {
        // Regra de Negócio: Não permite cadastrar e-mails duplicados
        validar(user,true);user.setId(null);user.setDatacri(new java.util.Date());
        // Perfil escolhido no cadastro ("Sou tutor" ou "Tenho um pet shop"). Só muda o modo inicial do app.
        if(user.getPerfil()==null||user.getPerfil().isBlank())user.setPerfil("TUTOR");
        if(!java.util.Set.of("TUTOR","PET_SHOP").contains(user.getPerfil()))throw new RulesException("Perfil inválido.");
        if (userRepository.findByEmail(user.getEmail()).isPresent()) {
            throw new RulesException("Já existe um usuário cadastrado com este e-mail!");
        }
        user.setSenha(passwordEncoder.encode(user.getSenha()));
        if (user.getDatacri() == null) {
            user.setDatacri(new java.util.Date());
        }
        return userRepository.save(user);
    }

        @Transactional
        public User updateUser(Long id, User dto) {
            User usuarioLogado = SecurityUtils.getAuthenticatedUser();
            if (!usuarioLogado.getId().equals(id)) {
                throw new ForbiddenException("Você não tem permissão para alterar os dados de outro usuário.");
            }

            validar(dto,false);
            User userExistente = buscarPorId(id);

            userExistente.setNome(dto.getNome());
            userExistente.setEmail(dto.getEmail());
            if (dto.getSenha() != null && !dto.getSenha().isBlank()) {
                userExistente.setSenha(passwordEncoder.encode(dto.getSenha()));
            }
            userExistente.setPhone(dto.getPhone());
            userExistente.setEndereco(dto.getEndereco());

            return userRepository.save(userExistente);
        }

    private void validar(User u,boolean novo){if(u.getNome()==null||u.getNome().isBlank()||u.getNome().length()>255||u.getEmail()==null||!u.getEmail().matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")||u.getEmail().length()>255||u.getPhone()==null||!u.getPhone().matches("[1-9][0-9]{9,10}")||u.getEndereco()==null||u.getEndereco().isBlank()||u.getEndereco().length()>255||(novo||u.getSenha()!=null&&!u.getSenha().isBlank())&&(u.getSenha()==null||u.getSenha().length()<6||u.getSenha().getBytes(java.nio.charset.StandardCharsets.UTF_8).length>72))throw new RulesException("Dados da conta inválidos.");u.setEmail(u.getEmail().trim().toLowerCase(java.util.Locale.ROOT));}
    /** Troca o modo preferido (tutor ou pet shop). O modo pet shop exige ter um pet shop cadastrado. */
    @Transactional
    public User mudarPerfil(String perfil) {
        User u = buscarPorId(SecurityUtils.getAuthenticatedUser().getId());
        if (!java.util.Set.of("TUTOR", "PET_SHOP").contains(perfil)) throw new RulesException("Perfil inválido.");
        if ("PET_SHOP".equals(perfil) && !u.isLojista()) throw new RulesException("Cadastre um pet shop para usar o modo pet shop.");
        u.setPerfil(perfil);
        userRepository.save(u);
        return u;
    }
    @Transactional
    public void deleteUser(Long id) {
        User usuarioLogado = SecurityUtils.getAuthenticatedUser();
        if (!usuarioLogado.getId().equals(id)) {
            throw new ForbiddenException("Você não tem permissão para deletar a conta de outro usuário.");
        }
        User user = buscarPorId(id);
        userRepository.delete(user);
    }
}
