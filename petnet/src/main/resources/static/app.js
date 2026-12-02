const loginScreen = document.getElementById("login-screen");
const dashboardScreen = document.getElementById("dashboard-screen");
const loginForm = document.getElementById("login-form");
const petForm = document.getElementById("pet-form");
const petsList = document.getElementById("pets-list");

// Helper para chamadas à API com JWT e leitura do ProblemDetail
async function apiFetch(endpoint, options = {}) {
    const token = localStorage.getItem("token");

    const headers = {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
    };

    const response = await fetch(endpoint, { ...options, headers });

    if (response.status === 401 && endpoint !== "/api/auth/login") {
        logout();
        return;
    }

    if (response.status === 204) return null;

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(data?.detail || "Erro ao processar a requisição.");
    }

    return data;
}

function showError(elementId, message) {
    const el = document.getElementById(elementId);
    if (!message) {
        el.classList.add("hidden");
        el.textContent = "";
        return;
    }
    el.textContent = message;
    el.classList.remove("hidden");
}

function showDashboard(user) {
    loginScreen.classList.add("hidden");
    dashboardScreen.classList.remove("hidden");
    document.getElementById("user-name").textContent = user.nome || user.email;
    carregarPets();
}

function logout() {
    localStorage.clear();
    dashboardScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");
}

// Verifica se já existe sessão ativa ao abrir a página
const savedUser = localStorage.getItem("user");
if (savedUser && localStorage.getItem("token")) {
    showDashboard(JSON.parse(savedUser));
}

// Evento de Login
loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("login-error", "");

    const email = document.getElementById("email").value;
    const senha = document.getElementById("senha").value;

    try {
        const data = await apiFetch("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, senha }),
        });

        const user = { id: data.userId, nome: data.nome, email: data.email };
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(user));

        showDashboard(user);
    } catch (err) {
        showError("login-error", err.message);
    }
});

document.getElementById("logout-btn").addEventListener("click", logout);

// Carregar lista de Pets
async function carregarPets() {
    showError("dash-error", "");
    try {
        const pets = await apiFetch("/api/pets");
        renderPets(pets || []);
    } catch (err) {
        showError("dash-error", err.message);
    }
}

function renderPets(pets) {
    if (pets.length === 0) {
        petsList.innerHTML = `<p>Nenhum pet encontrado.</p>`;
        return;
    }

    petsList.innerHTML = pets
        .map(
            (pet) => `
      <div class="card pet-card">
        <div>
          <h4>${pet.nome}</h4>
          <p>${pet.especie} • ${pet.porte}</p>
          ${pet.raca ? `<small>Raça: ${pet.raca}</small>` : ""}
        </div>
        <button class="btn-danger" onclick="deletarPet(${pet.id})">Excluir</button>
      </div>
    `
        )
        .join("");
}

// Cadastrar Pet
petForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("dash-error", "");

    const user = JSON.parse(localStorage.getItem("user"));
    const payload = {
        nome: document.getElementById("pet-nome").value,
        raca: document.getElementById("pet-raca").value,
        especie: document.getElementById("pet-especie").value,
        porte: document.getElementById("pet-porte").value,
        userId: user.id,
    };

    try {
        await apiFetch("/api/pets", {
            method: "POST",
            body: JSON.stringify(payload),
        });
        petForm.reset();
        carregarPets();
    } catch (err) {
        showError("dash-error", err.message);
    }
});

// Excluir Pet (global para o onclick)
window.deletarPet = async function (id) {
    showError("dash-error", "");
    try {
        await apiFetch(`/api/pets/${id}`, { method: "DELETE" });
        carregarPets();
    } catch (err) {
        showError("dash-error", err.message);
    }
};