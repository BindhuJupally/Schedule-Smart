import { useEffect, useState } from "react";
import { Box, Typography, Container, Fab } from "@mui/material";
import { EastRounded } from "@mui/icons-material";
import { useNavigate } from "react-router-dom";

function Home() {
  const [mousePos, setMousePos] = useState({ x: -100, y: -100 });

  const navigate = useNavigate();

  useEffect(() => {
    document.title = "Home | Schedule Smart";
  }, []);

  const handleMouseMove = (e) => {
    setMousePos({ x: e.clientX, y: e.clientY });
  };

  return (
    <Box
      onMouseMove={handleMouseMove}
      sx={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#f5f5f5",
        overflow: "hidden",
        "::before": {
          content: '""',
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          backgroundSize: "5rem 2rem",
          backgroundImage:
            "linear-gradient(to right, rgba(0, 0, 0, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 0, 0, 0.05) 1px, transparent 1px)",
        },
        "::after": {
          content: '""',
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          backgroundSize: "5rem 2rem",
          backgroundImage:
            "linear-gradient(to right, rgba(0, 50, 255, 0.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(0, 50, 255, 0.3) 1px, transparent 1px)",
          maskImage: `radial-gradient(circle 100px at ${mousePos.x}px ${mousePos.y}px, rgba(0,0,0,1) 30%, rgba(0,0,0,0) 100%)`,
          WebkitMaskImage: `radial-gradient(circle 100px at ${mousePos.x}px ${mousePos.y}px, rgba(0,0,0,1) 30%, rgba(0,0,0,0) 100%)`,
          transition: "top 0.05s ease, left 0.05s ease",
        },
      }}
    >
      <Container maxWidth="md" sx={{ textAlign: "center", mt: 5, zIndex: 1 }}>
        <Typography variant="h2" fontWeight="bold" gutterBottom>
          Schedule Smart
        </Typography>
        <Typography variant="h5" color="text.secondary">
          Tell us what you need and we'll craft the perfect schedule for you!
        </Typography>

        <Box sx={{ height: "2rem" }}></Box>

        <Fab
          variant="extended"
          color="primary"
          size="large"
          onClick={() => navigate("/setup")}
        >
          <Typography sx={{ textTransform: "none", mx: 1 }}>
            Get Started
          </Typography>
          <EastRounded />
        </Fab>
      </Container>
    </Box>
  );
}

export default Home;
