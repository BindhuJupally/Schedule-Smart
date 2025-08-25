
let globalIdCounter = 0;

const generateId = (prefix = "id") => {
    globalIdCounter += 1;
    return `${prefix}-${globalIdCounter}-${Date.now()}`;
}

export default generateId;
