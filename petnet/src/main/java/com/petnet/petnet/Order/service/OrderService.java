package com.petnet.petnet.Order.service;
import com.petnet.petnet.Exception.*;
import com.petnet.petnet.Order.model.Order;
import com.petnet.petnet.Order.repository.OrderRepository;
import com.petnet.petnet.security.SecurityUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
@Service
public class OrderService {
    private final OrderRepository orderRepository;
    private final FluxoService fluxo;
    public OrderService(OrderRepository orderRepository,FluxoService fluxo){this.orderRepository=orderRepository;this.fluxo=fluxo;}
    private Long uid(){return SecurityUtils.getAuthenticatedUser().getId();}
    public List<Order> showAllOrders(){return orderRepository.findAll().stream().filter(o->uid().equals(o.getUserId())).toList();}
    public Order buscarPedidoPorId(Long id){var o=orderRepository.findById(id).orElseThrow(()->new NotFoundException("Pedido não encontrado."));if(!uid().equals(o.getUserId()))throw new ForbiddenException("Pedido de outro tutor.");return o;}
    @Transactional public Order salvar(Order o){var r=fluxo.criar(new FluxoService.NovoPedido(List.of(new FluxoService.Item(o.getPetId(),o.getServ_id())),null,"",false));return buscarPedidoPorId(((Number)r.get("id")).longValue());}
    @Transactional public Order updateOrder(Long id,Order dto){if(dto.getPediStatus()!=Order.PediStatus.CANCELADO)throw new RulesException("Use as operações de propostas e serviços para alterar o status.");fluxo.cancelar(id);return buscarPedidoPorId(id);}
    @Transactional public void deleteOrder(Long id){throw new RulesException("Use o cancelamento para preservar o histórico.");}
}
