package com.petnet.petnet.Pet.service;

import com.petnet.petnet.Exception.*;
import com.petnet.petnet.security.SecurityUtils;
import com.petnet.petnet.Pet.model.Pet;
import com.petnet.petnet.Pet.repository.PetRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class PetService {
    private final PetRepository petRepository;
    private final org.springframework.jdbc.core.JdbcTemplate db;

    public PetService(PetRepository petRepository, org.springframework.jdbc.core.JdbcTemplate db) { this.petRepository = petRepository; this.db=db;}

    public List<Pet> showAllPets() {
        return petRepository.findAll().stream().filter(p->uid().equals(p.getUserId())).toList();
    }

    public Pet buscarPetPorId(Long id) {
        var pet=petRepository.findById(id).orElseThrow(()->new NotFoundException("Pet não encontrado."));
        if(!uid().equals(pet.getUserId()))throw new ForbiddenException("Pet de outro tutor.");return pet;
    }

    @Transactional
    public Pet salvar(Pet pet) { validar(pet);pet.setId(null);pet.setUserId(uid());return petRepository.save(pet); }
    private Long uid(){return SecurityUtils.getAuthenticatedUser().getId();}
    private void validar(Pet p){if(p.getNomePet()==null||p.getNomePet().isBlank()||p.getNomePet().length()>255||p.getEspecie()==null||p.getEspecie().isBlank()||p.getEspecie().length()>255||p.getRaca()==null||p.getRaca().isBlank()||p.getRaca().length()>255||p.getPeso()==null||!Double.isFinite(p.getPeso())||p.getPeso()<0.1||p.getNasc()!=null&&p.getNasc().isAfter(java.time.LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo"))))throw new RulesException("Dados do pet inválidos.");}

    @Transactional
    public Pet updatePet(Long id, Pet dto) {
        Pet petExistente = buscarPetPorId(id);

        validar(dto);
        petExistente.setNomePet(dto.getNomePet());
        petExistente.setObserv(dto.getObserv());
        petExistente.setPeso(dto.getPeso());
        petExistente.setNasc(dto.getNasc());
        petExistente.setEspecie(dto.getEspecie());
        petExistente.setRaca(dto.getRaca());

        return petRepository.save(petExistente);
    }

    @Transactional
    public void deletePet(Long id) {
        Pet pet = buscarPetPorId(id);
        if(db.queryForObject("SELECT count(*) FROM pedidos p WHERE p.pet_id=? OR EXISTS (SELECT 1 FROM pet_itens i WHERE i.pedi_id=p.pedi_id AND i.pet_id=?)",Long.class,id,id)>0)throw new RulesException("O pet possui histórico de pedidos e não pode ser excluído.");
        petRepository.delete(pet);
    }
}
