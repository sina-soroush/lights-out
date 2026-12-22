import pytest
from django.contrib.auth import authenticate
from django.db import IntegrityError

from accounts.models import User

pytestmark = pytest.mark.django_db


def test_capital_letters_in_an_email_make_no_difference():
    user = User.objects.create_user("Ada@Example.com", "correct horse battery")

    assert user.email == "ada@example.com"
    assert authenticate(username="ADA@example.com", password="correct horse battery") == user


def test_the_same_email_cannot_be_used_twice():
    User.objects.create_user("ada@example.com")

    with pytest.raises(IntegrityError):
        User.objects.create_user("ADA@example.com")


def test_the_database_refuses_an_email_that_was_not_lowercased():
    with pytest.raises(IntegrityError):
        User(email="Ada@example.com").save()


def test_an_account_without_a_password_cannot_sign_in_with_one():
    user = User.objects.create_user("ada@example.com")

    assert not user.has_usable_password()
    assert authenticate(username="ada@example.com", password="") is None
