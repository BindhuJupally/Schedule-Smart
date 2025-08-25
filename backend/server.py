from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import prog

app = FastAPI()

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Use ["http://localhost:3000"] for better security
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class InputData(BaseModel):
    weeks: int
    days_per_week: int
    hours_per_day: int
    data: list[dict]

@app.post("/timetable")
def calculate(input_data: InputData):
    print(input_data)
    try:
        result = prog.main(input_data.data, input_data.weeks, input_data.days_per_week, input_data.hours_per_day)
        return {"result": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Run the server
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
