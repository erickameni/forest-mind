# -*- coding: utf-8 -*-
"""Point d'entrée pour l'hébergement Python « Passenger » (PlanetHoster N0C, cPanel « Setup Python App »).
Fichier de démarrage : passenger_wsgi.py    Point d'entrée : application
Aucune bibliothèque à installer : FOREST-MIND n'utilise que la bibliothèque standard de Python."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import application  # noqa: E402,F401
