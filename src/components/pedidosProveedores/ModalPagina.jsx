import { createPortal } from "react-dom";
import Modal from "../common/Modal";

/** Modal sobre toda la página: dentro de un panel quedaría centrado en el panel y no en la pantalla. */
const ModalPagina = (props) => createPortal(<Modal {...props} />, document.body);

export default ModalPagina;
