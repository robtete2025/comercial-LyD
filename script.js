let carrito = [];

// Cargar fecha de hoy por defecto al iniciar
document.addEventListener('DOMContentLoaded', () => {
    const fechaInput = document.getElementById('cliente-fecha');
    if(fechaInput) fechaInput.valueAsDate = new Date();
});

// --- NAVEGACIÓN ---
window.mostrarSeccion = (id) => {
    document.querySelectorAll('.modulo-content').forEach(s => s.style.display = 'none');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    const seccion = document.getElementById('sec-' + id);
    if(seccion) seccion.style.display = 'block';
    
    // Si la sección es historial, cargar desde Firebase
    if(id === 'historial') cargarHistorial();
};

// --- GESTIÓN DEL CARRITO ---
window.agregarAlCarrito = () => {
    const nombre = document.getElementById('prod-nombre').value;
    const precio = parseFloat(document.getElementById('prod-precio').value);
    const cant = parseInt(document.getElementById('prod-cant').value);

    if (!nombre || isNaN(precio) || cant <= 0) {
        return alert("Por favor, completa los datos del producto correctamente.");
    }

    const subtotal = precio * cant;
    carrito.push({ 
        nombre: nombre.toUpperCase(), 
        precio: precio, 
        cantidad: cant, 
        subtotal: subtotal 
    });

    actualizarCarritoUI();
    
    // Limpiar campos y dar foco al nombre para el siguiente producto
    document.getElementById('prod-nombre').value = "";
    document.getElementById('prod-precio').value = "";
    document.getElementById('prod-cant').value = 1;
    document.getElementById('prod-nombre').focus();
};

function actualizarCarritoUI() {
    const tbody = document.querySelector('#tabla-carrito tbody');
    tbody.innerHTML = carrito.map((i, index) => `
        <tr>
            <td>${i.nombre}</td>
            <td>${i.cantidad}</td>
            <td>S/ ${i.subtotal.toFixed(2)}</td>
            <td><button onclick="eliminarItem(${index})" style="background:none; border:none; cursor:pointer;">❌</button></td>
        </tr>
    `).join('');
    
    const total = carrito.reduce((acc, i) => acc + i.subtotal, 0);
    document.getElementById('total-venta').innerText = `S/ ${total.toFixed(2)}`;
}

window.eliminarItem = (index) => {
    carrito.splice(index, 1);
    actualizarCarritoUI();
};

// --- EMISIÓN DE DOCUMENTOS (CON IGV AUTOMÁTICO) ---
window.prepararEmision = async (tipo) => {
    if (carrito.length === 0) return alert("El carrito está vacío.");

    const nombreCli = document.getElementById('cliente-nombre').value.toUpperCase();
    const fechaCli = document.getElementById('cliente-fecha').value;
    const docCli = document.getElementById('cliente-doc').value;
    const dirCli = document.getElementById('cliente-dir').value.toUpperCase();

    if (!nombreCli || !fechaCli) return alert("Ingresa al menos la fecha y el nombre del cliente.");

    const totalVenta = carrito.reduce((acc, i) => acc + i.subtotal, 0);
    
    // Cálculo automático de IGV (Base Imponible)
    const subtotalCalculado = totalVenta / 1.18;
    const igvCalculado = totalVenta - subtotalCalculado;

    const datosVenta = {
        fecha: fechaCli,
        nombre: nombreCli,
        doc: docCli,
        dir: dirCli,
        tipo: tipo,
        subtotal: subtotalCalculado.toFixed(2),
        igv: igvCalculado.toFixed(2),
        total: totalVenta.toFixed(2),
        productos: carrito.map(i => `${i.cantidad}x ${i.nombre}`).join(", "),
        itemsDetallados: carrito, // Guardamos el array completo para el historial
        timestamp: new Date()
    };

    try {
        // Guardar en Firebase
        await window.fs.addDoc(window.fs.collection(window.db, "ventas"), datosVenta);

        // Mostrar en el Modal (Diseño Boleta Comercial L&D)
        abrirVisualizadorDocumento(datosVenta);

    } catch (e) {
        console.error("Error al guardar:", e);
        alert("Hubo un error al conectar con Firebase.");
    }
};

// --- VISUALIZADOR DE DOCUMENTOS (REUTILIZABLE) ---
function abrirVisualizadorDocumento(data) {
    // Rellenar cabecera del cliente
    document.getElementById('p-fecha').innerText = data.fecha;
    document.getElementById('p-nombre').innerText = data.nombre;
    document.getElementById('p-doc').innerText = data.doc || "-------";
    document.getElementById('p-dir').innerText = data.dir || "-------";

    // Rellenar tabla de productos
    const tbody = document.getElementById('detalles-boleta');
    
    // Si viene del historial con items detallados, los usamos, si no, usamos el carrito actual
    const itemsAMostrar = data.itemsDetallados || carrito;

    tbody.innerHTML = itemsAMostrar.map(i => `
        <tr>
            <td>${i.cantidad}</td>
            <td>${i.nombre}</td>
            <td>${i.precio.toFixed(2)}</td>
            <td>${i.subtotal.toFixed(2)}</td>
        </tr>
    `).join('');

    document.getElementById('total-boleta-final').innerText = data.total;
    
    // Mostrar el modal
    document.getElementById('modal-boleta').style.display = 'flex';
}

window.cerrarDocumento = (id) => {
    document.getElementById(id).style.display = 'none';
    // Solo limpiamos el carrito si estamos cerrando después de una venta nueva
    // (Si solo estábamos "viendo" el historial, no debería afectar al carrito actual)
    if(id === 'modal-boleta' && carrito.length > 0) {
        carrito = [];
        actualizarCarritoUI();
        // Limpiar campos cliente
        document.getElementById('cliente-nombre').value = "";
        document.getElementById('cliente-doc').value = "";
        document.getElementById('cliente-dir').value = "";
    }
};

// --- HISTORIAL ---
async function cargarHistorial() {
    const tbody = document.getElementById('body-historial');
    tbody.innerHTML = "<tr><td colspan='4'>Cargando historial...</td></tr>";
    
    try {
        const q = window.fs.query(window.fs.collection(window.db, "ventas"), window.fs.orderBy("timestamp", "desc"));
        const snap = await window.fs.getDocs(q);
        
        tbody.innerHTML = "";
        snap.forEach(doc => {
            const v = doc.data();
            const tr = document.createElement('tr');
            
            tr.innerHTML = `
                <td>${v.fecha}</td>
                <td>${v.nombre}</td>
                <td><span class="badge-${v.tipo.toLowerCase()}">${v.tipo}</span></td>
                <td>S/ ${v.total}</td>
                <td><button class="btn-ver" id="btn-view-${doc.id}">👁️ Ver</button></td>
            `;
            tbody.appendChild(tr);

            // Asignar evento al botón de ver
            document.getElementById(`btn-view-${doc.id}`).onclick = () => {
                abrirVisualizadorDocumento(v);
            };
        });
    } catch (e) {
        tbody.innerHTML = "<tr><td colspan='4'>Error al cargar datos.</td></tr>";
        console.error(e);
    }
}
window.exportarExcel = async () => {
    try {
        const q = window.fs.query(window.fs.collection(window.db, "ventas"), window.fs.orderBy("timestamp", "desc"));
        const snap = await window.fs.getDocs(q);
        
        if (snap.empty) return alert("No hay datos para exportar");

        // Cabeceras del archivo
        let csvContent = "Fecha;Cliente;DNI_RUC;Tipo;Subtotal;IGV;Total;Productos\n";

        snap.forEach(doc => {
            const v = doc.data();
            // Formateamos los datos para evitar problemas con los puntos y comas
            const fila = [
                v.fecha,
                v.nombre.replace(/;/g, ""), 
                v.doc || "---",
                v.tipo,
                v.subtotal,
                v.igv,
                v.total,
                v.productos.replace(/;/g, "-") // Reemplazamos comas por guiones para no romper el CSV
            ];
            csvContent += fila.join(";") + "\n";
        });

        // Crear el archivo y descargarlo
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        
        link.setAttribute("href", url);
        link.setAttribute("download", `Ventas_Comercial_LyD_${new Date().toLocaleDateString()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        console.log("✅ Reporte contable generado");
    } catch (e) {
        console.error("Error al exportar:", e);
        alert("Error al generar el reporte");
    }
};