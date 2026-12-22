from django.urls import path

from . import views

urlpatterns = [
    path("races", views.RaceList.as_view()),
    path("races/<int:race_id>", views.RaceDetail.as_view()),
    path("races/<int:race_id>/play", views.Play.as_view()),
]
